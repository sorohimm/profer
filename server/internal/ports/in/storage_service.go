package in

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type StorageService interface {
	CheckStorageLimits(ctx context.Context, projectID string, fileSize int64) error
	TrackStorageUsage(ctx context.Context, projectID string, deltaBytes int64) error
	GetStorageInfo(ctx context.Context, topN int) (*StorageData, error)
	ResetProjectStorageCounter(ctx context.Context, projectID string) error
	UpdateAccountStorageLimit(ctx context.Context, limitBytes int64) error
	UpdateProjectStorageLimit(ctx context.Context, projectID string, limitBytes int64) error
}

type StorageData struct {
	Account     *entity.AccountSettings
	TopProjects []*entity.Project
}
