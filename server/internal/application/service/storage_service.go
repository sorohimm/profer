package service

import (
	"context"
	"fmt"

	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type StorageService struct {
	projectRepo         out.ProjectRepository
	accountSettingsRepo out.AccountSettingsRepository
	logger              *logger.Logger
}

type StorageServiceConfig struct {
	Logger *logger.Logger
}

func NewStorageService(
	projectRepo out.ProjectRepository,
	accountSettingsRepo out.AccountSettingsRepository,
	cfg *StorageServiceConfig,
) *StorageService {
	var log *logger.Logger

	if cfg != nil {
		log = cfg.Logger
	}

	if log == nil {
		log = logger.NewNop()
	}

	return &StorageService{
		projectRepo:         projectRepo,
		accountSettingsRepo: accountSettingsRepo,
		logger:              log,
	}
}

func (s *StorageService) CheckStorageLimits(
	ctx context.Context,
	projectID string,
	fileSize int64,
) error {
	const op = "StorageService.CheckStorageLimits"

	project, err := s.projectRepo.GetByID(ctx, projectID)
	if err != nil {
		return fmt.Errorf("%s: failed to get project: %w", op, err)
	}

	if project.StorageLimitBytes > 0 {
		if project.StorageUsedBytes+fileSize > project.StorageLimitBytes {
			s.logger.Warn("project storage limit exceeded",
				zap.String("op", op),
				zap.String("project_id", projectID),
				zap.Int64("used_bytes", project.StorageUsedBytes),
				zap.Int64("limit_bytes", project.StorageLimitBytes),
				zap.Int64("file_size", fileSize),
			)
			return entity.WrapProjectStorageLimitExceeded(op, projectID,
				project.StorageUsedBytes, project.StorageLimitBytes, fileSize)
		}
	}

	accountSettings, err := s.accountSettingsRepo.Get(ctx)
	if err != nil {
		s.logger.Warn("failed to get account settings, allowing storage",
			zap.String("op", op),
			zap.Error(err),
		)
		return nil
	}

	if accountSettings.TotalStorageLimitBytes > 0 {
		if accountSettings.TotalStorageUsedBytes+fileSize > accountSettings.TotalStorageLimitBytes {
			s.logger.Warn("account storage limit exceeded",
				zap.String("op", op),
				zap.Int64("used_bytes", accountSettings.TotalStorageUsedBytes),
				zap.Int64("limit_bytes", accountSettings.TotalStorageLimitBytes),
				zap.Int64("file_size", fileSize),
			)
			return entity.WrapAccountStorageLimitExceeded(
				op,
				accountSettings.TotalStorageUsedBytes,
				accountSettings.TotalStorageLimitBytes,
				fileSize,
			)
		}
	}

	return nil
}

func (s *StorageService) TrackStorageUsage(
	ctx context.Context,
	projectID string,
	deltaBytes int64,
) error {
	const op = "StorageService.TrackStorageUsage"

	if err := s.projectRepo.UpdateStorageUsed(ctx, projectID, deltaBytes); err != nil {
		s.logger.Error("failed to update project storage counter",
			zap.String("op", op),
			zap.String("project_id", projectID),
			zap.Int64("delta_bytes", deltaBytes),
			zap.Error(err),
		)
		return fmt.Errorf("%s: failed to update project storage: %w", op, err)
	}

	if err := s.accountSettingsRepo.UpdateStorageUsed(ctx, deltaBytes); err != nil {
		s.logger.Error("failed to update account storage counter",
			zap.String("op", op),
			zap.Int64("delta_bytes", deltaBytes),
			zap.Error(err),
		)
	}

	s.logger.Debug("storage usage tracked",
		zap.String("project_id", projectID),
		zap.Int64("delta_bytes", deltaBytes),
	)

	return nil
}

func (s *StorageService) GetStorageInfo(ctx context.Context, topN int) (*in.StorageData, error) {
	const op = "StorageService.GetStorageInfo"

	accountSettings, err := s.accountSettingsRepo.Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to get account settings: %w", op, err)
	}

	topProjects, err := s.projectRepo.GetTopByStorage(ctx, topN)
	if err != nil {
		return nil, fmt.Errorf("%s: failed to get top projects: %w", op, err)
	}

	return &in.StorageData{
		Account:     accountSettings,
		TopProjects: topProjects,
	}, nil
}

func (s *StorageService) ResetProjectStorageCounter(ctx context.Context, projectID string) error {
	const op = "StorageService.ResetProjectStorageCounter"

	project, err := s.projectRepo.GetByID(ctx, projectID)
	if err != nil {
		return fmt.Errorf("%s: failed to get project: %w", op, err)
	}

	storageToReclaim := project.StorageUsedBytes

	s.logger.Info("resetting project storage counter",
		zap.String("project_id", projectID),
		zap.Int64("storage_to_reclaim", storageToReclaim),
	)

	if storageToReclaim > 0 {
		if err := s.projectRepo.UpdateStorageUsed(ctx, projectID, -storageToReclaim); err != nil {
			return fmt.Errorf("%s: failed to reset project storage: %w", op, err)
		}

		if err := s.accountSettingsRepo.UpdateStorageUsed(ctx, -storageToReclaim); err != nil {
			s.logger.Warn("failed to update account storage after reset",
				zap.String("op", op),
				zap.Error(err),
			)
		}
	}

	return nil
}

func (s *StorageService) UpdateAccountStorageLimit(ctx context.Context, limitBytes int64) error {
	const op = "StorageService.UpdateAccountStorageLimit"

	settings, err := s.accountSettingsRepo.Get(ctx)
	if err != nil {
		return fmt.Errorf("%s: failed to get account settings: %w", op, err)
	}

	settings.TotalStorageLimitBytes = limitBytes
	if err := s.accountSettingsRepo.Update(ctx, settings); err != nil {
		return fmt.Errorf("%s: failed to update account settings: %w", op, err)
	}

	return nil
}

func (s *StorageService) UpdateProjectStorageLimit(
	ctx context.Context,
	projectID string,
	limitBytes int64,
) error {
	const op = "StorageService.UpdateProjectStorageLimit"

	project, err := s.projectRepo.GetByID(ctx, projectID)
	if err != nil {
		return fmt.Errorf("%s: failed to get project: %w", op, err)
	}

	project.StorageLimitBytes = limitBytes
	if err := s.projectRepo.Update(ctx, project); err != nil {
		return fmt.Errorf("%s: failed to update project: %w", op, err)
	}

	return nil
}

func GenerateStorageKey(profile *entity.Profile) string {
	return fmt.Sprintf("%s/%s/%s_%s.pb.gz",
		profile.TargetID,
		profile.Type,
		profile.CollectedAt.Format("20060102_150405"),
		profile.ID[:8],
	)
}
