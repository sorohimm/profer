package service

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/pprof/profile"
	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type IngestService struct {
	profileRepo    out.ProfileRepository
	targetRepo     out.TargetRepository
	storage        out.Storage
	storageService *StorageService
	logger         *logger.Logger

	serviceCache   map[string]string
	serviceCacheMu sync.RWMutex
}

type IngestServiceConfig struct {
	Logger *logger.Logger
}

func NewIngestService(
	profileRepo out.ProfileRepository,
	targetRepo out.TargetRepository,
	storage out.Storage,
	storageService *StorageService,
	cfg *IngestServiceConfig,
) *IngestService {
	var log *logger.Logger

	if cfg != nil {
		log = cfg.Logger
	}

	if log == nil {
		log = logger.NewNop()
	}

	return &IngestService{
		profileRepo:    profileRepo,
		targetRepo:     targetRepo,
		storage:        storage,
		storageService: storageService,
		logger:         log,
		serviceCache:   make(map[string]string),
	}
}

var _ in.IngestService = (*IngestService)(nil)

func (s *IngestService) Ingest(
	ctx context.Context,
	req in.IngestProfileDTO,
) (*entity.Profile, error) {
	const op = "IngestService.Ingest"

	fileSize := int64(len(req.Data))

	if err := s.storageService.CheckStorageLimits(ctx, req.ProjectID, fileSize); err != nil {
		s.logger.Warn("storage limit check failed",
			zap.String("op", op),
			zap.String("project_id", req.ProjectID),
			zap.String("service", req.ServiceName),
			zap.Int64("file_size", fileSize),
			zap.Error(err),
		)
		return nil, err
	}

	targetID, err := s.GetOrCreateService(ctx, req.ProjectID, req.ServiceName, req.Labels)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to get/create service: %w", op, err)
	}

	prof, parseErr := profile.ParseData(req.Data)
	if parseErr != nil {
		prof, parseErr = profile.Parse(bytes.NewReader(req.Data))
		if parseErr != nil {
			s.logger.Warn("failed to parse profile data, storing anyway",
				zap.String("op", op),
				zap.String("service", req.ServiceName),
				zap.String("type", string(req.ProfileType)),
				zap.Error(parseErr),
			)
		}
	}

	profileEntity := entity.NewProfile(targetID, req.ProfileType, req.Data)
	profileEntity.Duration = req.Duration
	profileEntity.CollectedAt = req.CollectedAt

	profileEntity.Metadata = entity.ProfileMetadata{
		GoVersion:    req.Metadata.GoVersion,
		RuntimeOS:    req.Metadata.RuntimeOS,
		RuntimeArch:  req.Metadata.RuntimeArch,
		NumGoroutine: req.Metadata.NumGoroutine,
	}

	if req.Metadata.MemStats != nil {
		profileEntity.Metadata.MemStats = &entity.MemoryStats{
			Alloc:      req.Metadata.MemStats.Alloc,
			TotalAlloc: req.Metadata.MemStats.TotalAlloc,
			Sys:        req.Metadata.MemStats.Sys,
			NumGC:      req.Metadata.MemStats.NumGC,
		}
	}

	if prof != nil {
		totalValue, unit, sampleValues := s.extractProfileMetrics(prof)
		profileEntity.TotalValue = totalValue
		profileEntity.Unit = unit
		profileEntity.SampleValues = sampleValues
	}

	storageKey := GenerateStorageKey(profileEntity)
	storagePath, err := s.storage.Store(ctx, storageKey, req.Data)
	if err != nil {
		return nil, entity.WrapStorageFailed(op, storageKey, err)
	}
	profileEntity.StoragePath = storagePath

	profileEntity.Data = nil

	if err := s.profileRepo.Create(ctx, profileEntity); err != nil {
		if delErr := s.storage.Delete(ctx, storageKey); delErr != nil {
			s.logger.Warn("failed to cleanup storage after db error",
				zap.String("op", op),
				zap.String("storage_key", storageKey),
				zap.Error(delErr),
			)
		}

		if isForeignKeyError(err) {
			s.invalidateServiceCache(req.ProjectID, req.ServiceName)
			return nil, fmt.Errorf("%s: %w", op, entity.ErrTargetDeleted)
		}

		return nil, fmt.Errorf("%s: failed to save profile: %w", op, err)
	}

	if err := s.storageService.TrackStorageUsage(ctx, req.ProjectID, fileSize); err != nil {
		s.logger.Warn("failed to track storage usage",
			zap.String("op", op),
			zap.String("project_id", req.ProjectID),
			zap.Int64("file_size", fileSize),
			zap.Error(err),
		)
	}

	s.logger.Info("profile ingested",
		zap.String("profile_id", profileEntity.ID),
		zap.String("service", req.ServiceName),
		zap.String("type", string(profileEntity.Type)),
		zap.Int64("size", profileEntity.Size),
	)

	return profileEntity, nil
}

func (s *IngestService) extractProfileMetrics(
	prof *profile.Profile,
) (int64, string, map[string]entity.SampleValue) {
	sampleValues := make(map[string]entity.SampleValue)
	var totalValue int64
	var unit string

	if len(prof.SampleType) == 0 || len(prof.Sample) == 0 {
		return 0, "", sampleValues
	}

	valueIdx := s.selectBestValueIndex(prof)

	if valueIdx < len(prof.SampleType) {
		st := prof.SampleType[valueIdx]
		unit = st.Unit
	}

	for _, sample := range prof.Sample {
		if valueIdx < len(sample.Value) {
			totalValue += sample.Value[valueIdx]
		}
	}

	for i, st := range prof.SampleType {
		var value int64
		for _, sample := range prof.Sample {
			if i < len(sample.Value) {
				value += sample.Value[i]
			}
		}
		sampleValues[st.Type] = entity.SampleValue{
			Unit:  st.Unit,
			Value: value,
		}
	}

	return totalValue, unit, sampleValues
}

func (*IngestService) selectBestValueIndex(prof *profile.Profile) int {
	if len(prof.SampleType) == 0 {
		return 0
	}

	priorities := map[string]int{
		"inuse_space":   100,
		"alloc_space":   90,
		"space":         85,
		"inuse_objects": 50,
		"alloc_objects": 40,
		"contentions":   80,
		"delay":         75,
		"samples":       60,
		"cpu":           55,
		"count":         30,
	}

	bestIdx := 0
	bestPriority := -1

	for i, st := range prof.SampleType {
		typeName := st.Type
		priority, found := priorities[typeName]
		if found && priority > bestPriority {
			bestPriority = priority
			bestIdx = i
		}
	}

	return bestIdx
}

func (s *IngestService) GetOrCreateService(
	ctx context.Context,
	projectID, serviceName string,
	labels map[string]string,
) (string, error) {
	const op = "IngestService.GetOrCreateService"

	cacheKey := projectID + ":" + serviceName

	s.serviceCacheMu.RLock()
	if targetID, ok := s.serviceCache[cacheKey]; ok {
		s.serviceCacheMu.RUnlock()
		return targetID, nil
	}
	s.serviceCacheMu.RUnlock()

	pushURL := "push://" + projectID + "/" + serviceName

	target, err := s.targetRepo.GetByURL(ctx, pushURL)
	if err != nil && !errors.Is(err, entity.ErrTargetNotFound) {
		return "", fmt.Errorf("%s: failed to check existing service: %w", op, err)
	}

	if target != nil {
		if target.ArchivedAt != nil {
			return "", fmt.Errorf("%s: %w", op, entity.ErrTargetDeleted)
		}
		if target.Config.Mode != entity.TargetModePush {
			return "", fmt.Errorf("%s: target %s is not in push mode", op, serviceName)
		}

		s.serviceCacheMu.Lock()
		s.serviceCache[cacheKey] = target.ID
		s.serviceCacheMu.Unlock()

		s.updateTargetLabels(ctx, op, target, labels)
		return target.ID, nil
	}

	now := time.Now()
	target = &entity.Target{
		ID:        valueobject.NewID(),
		ProjectID: projectID,
		Name:      serviceName,
		Labels:    labels,
		CreatedAt: now,
		UpdatedAt: now,
		Config: entity.TargetConfig{
			URL:           pushURL,
			Headers:       make(map[string]string),
			Enabled:       true,
			Mode:          entity.TargetModePush,
			RetentionDays: 30,
			Profiles: map[string]entity.ProfileSettings{
				string(valueobject.ProfileTypeCPU): {
					Enabled:    true,
					IntervalNs: int64(entity.DefaultProfileInterval),
					DurationNs: int64(entity.DefaultCPUDuration),
					Rate:       entity.DefaultCPUProfileRate,
				},
				string(valueobject.ProfileTypeHeap): {
					Enabled:    true,
					IntervalNs: int64(entity.DefaultProfileInterval),
					Rate:       entity.DefaultMemProfileRate,
				},
				string(valueobject.ProfileTypeGoroutine): {
					Enabled:    true,
					IntervalNs: int64(entity.DefaultProfileInterval),
				},
				string(valueobject.ProfileTypeBlock): {
					Enabled:    true,
					IntervalNs: int64(entity.DefaultProfileInterval),
					Rate:       1,
				},
			},
			ScrapeTimeoutNs: int64(30 * time.Second),
		},
		Status: &entity.TargetStatus{
			NextScrapeAt: now,
		},
	}

	if target.Labels == nil {
		target.Labels = make(map[string]string)
	}
	target.Labels["_push_mode"] = "true"

	if err := s.targetRepo.Create(ctx, target); err != nil {
		return "", fmt.Errorf("%s: failed to create service: %w", op, err)
	}

	s.serviceCacheMu.Lock()
	s.serviceCache[cacheKey] = target.ID
	s.serviceCacheMu.Unlock()

	s.logger.Info("created push service target",
		zap.String("project", projectID),
		zap.String("service", serviceName),
		zap.String("target_id", target.ID),
	)

	return target.ID, nil
}

func (s *IngestService) updateTargetLabels(ctx context.Context, op string, target *entity.Target, labels map[string]string) {
	if len(labels) == 0 {
		return
	}

	needsUpdate := false
	for k, v := range labels {
		if target.Labels[k] != v {
			target.Labels[k] = v
			needsUpdate = true
		}
	}

	if !needsUpdate {
		return
	}

	target.UpdatedAt = time.Now()
	if err := s.targetRepo.Update(ctx, target); err != nil {
		s.logger.Warn("failed to update service labels",
			zap.String("op", op),
			zap.String("service", target.Name),
			zap.Error(err),
		)
	}
}

func (s *IngestService) invalidateServiceCache(projectID, serviceName string) {
	cacheKey := projectID + ":" + serviceName
	s.serviceCacheMu.Lock()
	delete(s.serviceCache, cacheKey)
	s.serviceCacheMu.Unlock()
}

func isForeignKeyError(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "FOREIGN KEY constraint failed") ||
		strings.Contains(msg, "foreign key constraint") ||
		strings.Contains(msg, "violates foreign key")
}
