package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"time"

	"go.uber.org/zap"
	"golang.org/x/sync/errgroup"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/pprof"
)

type ProfileService struct {
	profileRepo    out.ProfileRepository
	targetRepo     out.TargetRepository
	storage        out.Storage
	collector      out.Collector
	storageService *StorageService
	parser         pprof.ParserInterface
	logger         *logger.Logger
}

type ProfileServiceConfig struct {
	Parser         pprof.ParserInterface
	Logger         *logger.Logger
	StorageService *StorageService
}

func NewProfileService(
	profileRepo out.ProfileRepository,
	targetRepo out.TargetRepository,
	storage out.Storage,
	collector out.Collector,
	cfg *ProfileServiceConfig,
) *ProfileService {
	var parser pprof.ParserInterface
	var log *logger.Logger
	var storageSvc *StorageService

	if cfg != nil {
		parser = cfg.Parser
		log = cfg.Logger
		storageSvc = cfg.StorageService
	}

	if parser == nil {
		parser = pprof.NewParser()
	}
	if log == nil {
		log = logger.NewNop()
	}

	return &ProfileService{
		profileRepo:    profileRepo,
		targetRepo:     targetRepo,
		storage:        storage,
		collector:      collector,
		storageService: storageSvc,
		parser:         parser,
		logger:         log,
	}
}

var _ in.ProfileService = (*ProfileService)(nil)

func (s *ProfileService) CollectProfile(
	ctx context.Context,
	req in.Profile,
) (*entity.Profile, error) {
	const op = "ProfileService.CollectProfile"

	target, err := s.targetRepo.GetByID(ctx, req.TargetID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, entity.WrapTargetNotFound(op, req.TargetID, err)
		}
		return nil, fmt.Errorf("%s: failed to get target: %w", op, err)
	}

	if !req.ProfileType.Valid() {
		return nil, entity.ErrInvalidProfileData
	}

	duration := req.Duration
	if duration == 0 && req.ProfileType.RequiresDuration() {
		duration = target.GetProfileDuration(req.ProfileType)
		if duration == 0 {
			duration = time.Duration(req.ProfileType.DefaultDurationSeconds()) * time.Second
		}
	}

	result, err := s.collector.CollectWithMetadata(ctx, target, req.ProfileType, duration)
	if err != nil {
		return nil, entity.WrapCollectionFailed(op, req.TargetID, err)
	}

	fileSize := int64(len(result.Data))

	if err := s.storageService.CheckStorageLimits(ctx, target.ProjectID, fileSize); err != nil {
		s.logger.Warn("storage limit check failed",
			zap.String("op", op),
			zap.String("target_id", target.ID),
			zap.String("project_id", target.ProjectID),
			zap.Int64("file_size", fileSize),
			zap.Error(err),
		)
		return nil, err
	}

	profile := entity.NewProfile(target.ID, req.ProfileType, result.Data)
	profile.Duration = duration
	profile.Metadata = result.Metadata
	profile.CollectedAt = result.CollectedAt
	profile.TotalValue = result.TotalValue
	profile.Unit = result.Unit
	profile.SampleValues = result.SampleValues

	storageKey := GenerateStorageKey(profile)
	storagePath, err := s.storage.Store(ctx, storageKey, result.Data)
	if err != nil {
		return nil, entity.WrapStorageFailed(op, storageKey, err)
	}
	profile.StoragePath = storagePath

	profile.Data = nil

	if err := s.profileRepo.Create(ctx, profile); err != nil {
		if delErr := s.storage.Delete(ctx, storageKey); delErr != nil {
			s.logger.Warn("failed to cleanup storage after db error",
				zap.String("op", op),
				zap.String("storage_key", storageKey),
				zap.Error(delErr),
			)
		}
		return nil, fmt.Errorf("%s: failed to save profile: %w", op, err)
	}

	if err := s.storageService.TrackStorageUsage(ctx, target.ProjectID, fileSize); err != nil {
		s.logger.Warn("failed to track storage usage",
			zap.String("op", op),
			zap.String("project_id", target.ProjectID),
			zap.Int64("file_size", fileSize),
			zap.Error(err),
		)
	}

	s.logger.Info("profile collected",
		zap.String("profile_id", profile.ID),
		zap.String("target_id", target.ID),
		zap.String("type", string(profile.Type)),
		zap.Int64("size", profile.Size),
	)

	return profile, nil
}

func (s *ProfileService) Get(ctx context.Context, id string) (*entity.Profile, error) {
	const op = "ProfileService.Get"

	profile, err := s.profileRepo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, entity.WrapProfileNotFound(op, id, err)
		}
		return nil, fmt.Errorf("%s: %w", op, err)
	}
	return profile, nil
}

func (s *ProfileService) GetRaw(ctx context.Context, id string) ([]byte, error) {
	const op = "ProfileService.GetRaw"

	profile, err := s.profileRepo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, entity.WrapProfileNotFound(op, id, err)
		}
		return nil, fmt.Errorf("%s: failed to get profile: %w", op, err)
	}

	data, err := s.storage.Retrieve(ctx, profile.StoragePath)
	if err != nil {
		return nil, entity.WrapReadFailed(op, profile.StoragePath, err)
	}

	return data, nil
}

func (s *ProfileService) GetProfileDataStream(
	ctx context.Context,
	id string,
) (io.ReadCloser, int64, error) {
	const op = "ProfileService.GetProfileDataStream"

	profile, err := s.profileRepo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, 0, entity.WrapProfileNotFound(op, id, err)
		}
		return nil, 0, fmt.Errorf("%s: failed to get profile: %w", op, err)
	}

	reader, err := s.storage.RetrieveStream(ctx, profile.StoragePath)
	if err != nil {
		return nil, 0, entity.WrapReadFailed(op, profile.StoragePath, err)
	}

	return reader, profile.Size, nil
}

func (s *ProfileService) List(
	ctx context.Context,
	filter in.ProfileFilter,
) (*in.ProfileList, error) {
	const op = "ProfileService.List"

	intervals := make([]out.TimeInterval, len(filter.Intervals))
	for i, interval := range filter.Intervals {
		intervals[i] = out.TimeInterval{
			ID:        interval.ID,
			StartTime: interval.StartTime,
			EndTime:   interval.EndTime,
		}
	}

	repoFilter := out.ProfileListFilter{
		TargetID:     filter.TargetID,
		ProfileTypes: filter.ProfileTypes,
		StartTime:    filter.StartTime,
		EndTime:      filter.EndTime,
		Intervals:    intervals,
		Limit:        filter.Limit,
		Offset:       filter.Offset,
	}

	if repoFilter.Limit <= 0 {
		repoFilter.Limit = 50
	}
	if repoFilter.Limit > 1000 {
		repoFilter.Limit = 1000
	}

	result, err := s.profileRepo.List(ctx, repoFilter)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", op, err)
	}

	return &in.ProfileList{
		Profiles:       result.Profiles,
		Total:          result.Total,
		IntervalCounts: result.IntervalCounts,
	}, nil
}

func (s *ProfileService) GetChartData(
	ctx context.Context,
	targetID string,
	startTime, endTime *time.Time,
	maxPoints int,
) (map[valueobject.ProfileType][]*entity.Profile, int64, error) { //nolint:lll
	const op = "ProfileService.GetChartData"

	if maxPoints <= 0 {
		maxPoints = 200
	}

	repoFilter := out.ProfileListFilter{
		TargetID:  targetID,
		StartTime: startTime,
		EndTime:   endTime,
		Limit:     10000,
	}

	listResult, err := s.profileRepo.List(ctx, repoFilter)
	if err != nil {
		return nil, 0, fmt.Errorf("%s: %w", op, err)
	}

	byType := make(map[valueobject.ProfileType][]*entity.Profile)
	for _, p := range listResult.Profiles {
		byType[p.Type] = append(byType[p.Type], p)
	}

	result := make(map[valueobject.ProfileType][]*entity.Profile)
	for profileType, typeProfiles := range byType {
		for i, j := 0, len(typeProfiles)-1; i < j; i, j = i+1, j-1 {
			typeProfiles[i], typeProfiles[j] = typeProfiles[j], typeProfiles[i]
		}

		if len(typeProfiles) <= maxPoints {
			result[profileType] = typeProfiles
		} else {
			result[profileType] = s.downsampleProfiles(typeProfiles, maxPoints)
		}
	}

	return result, listResult.Total, nil
}

func (*ProfileService) downsampleProfiles(
	profiles []*entity.Profile,
	maxPoints int,
) []*entity.Profile {
	if len(profiles) <= maxPoints {
		return profiles
	}

	step := float64(len(profiles)) / float64(maxPoints)
	result := make([]*entity.Profile, 0, maxPoints)

	for i := 0; i < maxPoints; i++ {
		startIdx := int(float64(i) * step)
		endIdx := int(float64(i+1) * step)
		if endIdx > len(profiles) {
			endIdx = len(profiles)
		}
		if startIdx >= len(profiles) {
			break
		}

		bucket := profiles[startIdx:endIdx]
		if len(bucket) == 0 {
			continue
		}

		var totalValue int64
		var maxProfile *entity.Profile
		for _, p := range bucket {
			totalValue += p.TotalValue
			if maxProfile == nil || p.TotalValue > maxProfile.TotalValue {
				maxProfile = p
			}
		}

		aggregated := &entity.Profile{
			ID:           maxProfile.ID,
			TargetID:     maxProfile.TargetID,
			Type:         maxProfile.Type,
			CollectedAt:  bucket[len(bucket)/2].CollectedAt,
			Size:         maxProfile.Size,
			StoragePath:  maxProfile.StoragePath,
			TotalValue:   totalValue / int64(len(bucket)),
			SampleValues: maxProfile.SampleValues,
			Metadata:     maxProfile.Metadata,
		}
		result = append(result, aggregated)
	}

	return result
}

func (s *ProfileService) Delete(ctx context.Context, id string) error {
	const op = "ProfileService.Delete"

	profile, err := s.profileRepo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return entity.WrapProfileNotFound(op, id, err)
		}
		return fmt.Errorf("%s: failed to get profile: %w", op, err)
	}

	var projectID string
	if s.storageService != nil {
		target, err := s.targetRepo.GetByID(ctx, profile.TargetID)
		if err == nil {
			projectID = target.ProjectID
		}
	}

	if err := s.storage.Delete(ctx, profile.StoragePath); err != nil {
		s.logger.Warn("failed to delete profile from storage",
			zap.String("op", op),
			zap.String("profile_id", id),
			zap.String("storage_path", profile.StoragePath),
			zap.Error(err),
		)
	}

	if err := s.profileRepo.Delete(ctx, id); err != nil {
		return fmt.Errorf("%s: failed to delete profile: %w", op, err)
	}

	if s.storageService != nil && projectID != "" {
		if err := s.storageService.TrackStorageUsage(ctx, projectID, -profile.Size); err != nil {
			s.logger.Warn("failed to decrement storage usage",
				zap.String("op", op),
				zap.String("project_id", projectID),
				zap.Int64("size", profile.Size),
				zap.Error(err),
			)
		}
	}

	s.logger.Info("profile deleted",
		zap.String("profile_id", id),
		zap.String("storage_path", profile.StoragePath),
	)

	return nil
}

func (s *ProfileService) CompareProfiles(
	ctx context.Context,
	baseID, targetID, sampleType string,
) (*entity.ProfileComparison, error) {
	const op = "ProfileService.CompareProfiles"

	var baseProfile, targetProfile *entity.Profile
	var baseData, targetData []byte

	g, ctx := errgroup.WithContext(ctx)

	g.Go(func() error {
		profile, err := s.profileRepo.GetByID(ctx, baseID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return fmt.Errorf("base profile: %w", entity.ErrProfileNotFound)
			}
			return fmt.Errorf("base profile: %w", err)
		}
		baseProfile = profile

		data, err := s.storage.Retrieve(ctx, profile.StoragePath)
		if err != nil {
			return fmt.Errorf("base profile data: %w", entity.ErrReadFailed)
		}
		baseData = data
		return nil
	})

	g.Go(func() error {
		profile, err := s.profileRepo.GetByID(ctx, targetID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return fmt.Errorf("target profile: %w", entity.ErrProfileNotFound)
			}
			return fmt.Errorf("target profile: %w", err)
		}
		targetProfile = profile

		data, err := s.storage.Retrieve(ctx, profile.StoragePath)
		if err != nil {
			return fmt.Errorf("target profile data: %w", entity.ErrReadFailed)
		}
		targetData = data
		return nil
	})

	if err := g.Wait(); err != nil {
		return nil, fmt.Errorf("%s: %w", op, err)
	}

	if baseProfile.Type != targetProfile.Type {
		return nil, entity.ErrProfileTypeMismatch
	}

	result, err := s.parser.Compare(baseData, targetData, sampleType)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to compare profiles: %w", op, err)
	}

	comparison := &entity.ProfileComparison{
		BaseProfile:   baseProfile,
		TargetProfile: targetProfile,
		Summary: entity.ComparisonSummary{
			TotalBase:    result.TotalBase,
			TotalTarget:  result.TotalTarget,
			TotalDelta:   result.TotalDelta,
			DeltaPercent: result.DeltaPercent,
		},
	}

	for _, f := range result.NewFunctions {
		comparison.Summary.NewFunctions = append(comparison.Summary.NewFunctions, mapDiffHotspotToEntity(f))
	}

	for _, f := range result.RemovedFunctions {
		comparison.Summary.RemovedFunctions = append(comparison.Summary.RemovedFunctions, mapDiffHotspotToEntity(f))
	}

	for _, g := range result.TopGrowers {
		comparison.Summary.TopGrowers = append(comparison.Summary.TopGrowers, mapDiffHotspotToEntity(g))
	}

	for _, sh := range result.TopShrinkers {
		comparison.Summary.TopShrinkers = append(comparison.Summary.TopShrinkers, mapDiffHotspotToEntity(sh))
	}

	return comparison, nil
}

func mapDiffHotspotToEntity(h pprof.DiffHotspot) entity.Hotspot {
	return entity.Hotspot{
		FunctionName:     h.FunctionName,
		File:             h.File,
		Line:             h.Line,
		Package:          h.Package,
		DeltaType:        string(h.DeltaType),
		BaseSelf:         h.BaseSelf,
		TargetSelf:       h.TargetSelf,
		SelfDelta:        h.SelfDelta,
		BaseCum:          h.BaseCum,
		TargetCum:        h.TargetCum,
		CumDelta:         h.CumDelta,
		SelfDeltaPercent: h.SelfDeltaPercent,
		CumDeltaPercent:  h.CumDeltaPercent,
	}
}

func (s *ProfileService) GetFlameGraph(
	ctx context.Context,
	id string,
	sampleType string,
) (*in.FlameGraph, error) {
	const op = "ProfileService.GetFlameGraph"

	profile, err := s.profileRepo.GetByID(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, entity.WrapProfileNotFound(op, id, err)
		}
		return nil, fmt.Errorf("%s: failed to get profile: %w", op, err)
	}

	data, err := s.storage.Retrieve(ctx, profile.StoragePath)
	if err != nil {
		return nil, entity.WrapReadFailed(op, profile.StoragePath, err)
	}

	result, err := s.parser.Graph(data, sampleType)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to parse profile: %w", op, err)
	}

	return s.buildFlameGraph(result, profile), nil
}

func (s *ProfileService) GetDiffFlameGraph(
	ctx context.Context,
	baseID, targetID, sampleType string,
) (*in.FlameGraph, error) {
	const op = "ProfileService.GetDiffFlameGraph"

	var baseProfile, targetProfile *entity.Profile
	var baseData, targetData []byte

	g, ctx := errgroup.WithContext(ctx)

	g.Go(func() error {
		profile, err := s.profileRepo.GetByID(ctx, baseID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return fmt.Errorf("base profile: %w", entity.ErrProfileNotFound)
			}
			return err
		}
		baseProfile = profile

		data, err := s.storage.Retrieve(ctx, profile.StoragePath)
		if err != nil {
			return fmt.Errorf("base profile data: %w", entity.ErrReadFailed)
		}
		baseData = data
		return nil
	})

	g.Go(func() error {
		profile, err := s.profileRepo.GetByID(ctx, targetID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return fmt.Errorf("target profile: %w", entity.ErrProfileNotFound)
			}
			return err
		}
		targetProfile = profile

		data, err := s.storage.Retrieve(ctx, profile.StoragePath)
		if err != nil {
			return fmt.Errorf("target profile data: %w", entity.ErrReadFailed)
		}
		targetData = data
		return nil
	})

	if err := g.Wait(); err != nil {
		return nil, fmt.Errorf("%s: %w", op, err)
	}

	if baseProfile.Type != targetProfile.Type {
		return nil, entity.ErrProfileTypeMismatch
	}

	result, err := s.parser.Diff(baseData, targetData, sampleType)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to parse profiles: %w", op, err)
	}

	_ = baseProfile
	return s.buildFlameGraph(result, targetProfile), nil
}

func (_ *ProfileService) buildFlameGraph(
	result *pprof.FlameGraphResult,
	profile *entity.Profile,
) *in.FlameGraph {
	stats := pprof.ComputeStats(result.Root)
	topFuncs := pprof.ComputeTopFunctions(result.Root, result.Root.Value, 20)

	unit := result.SelectedUnit
	if unit == "" {
		unit = profile.Unit
	}

	profileInfo := in.FlameGraphMeta{
		Type:                 string(profile.Type),
		SampleType:           result.SelectedType,
		Unit:                 unit,
		TotalValue:           result.Root.Value,
		AvailableSampleTypes: result.SampleTypes,
		CapturedAt:           profile.CollectedAt.Format(time.RFC3339),
	}
	if profile.Duration > 0 {
		profileInfo.Duration = profile.Duration.String()
	}
	if profile.Metadata.GoVersion != "" || profile.Metadata.RuntimeOS != "" {
		profileInfo.Metadata = &in.ProfileMeta{
			GoVersion:   profile.Metadata.GoVersion,
			RuntimeOS:   profile.Metadata.RuntimeOS,
			RuntimeArch: profile.Metadata.RuntimeArch,
		}
	}

	return &in.FlameGraph{
		Profile:      profileInfo,
		Stats:        *stats,
		TopFunctions: topFuncs,
		Root:         result.Root,
	}
}
