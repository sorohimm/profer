package out

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type TargetRepository interface {
	Create(ctx context.Context, target *entity.Target) error
	GetByID(ctx context.Context, id string) (*entity.Target, error)
	GetByURL(ctx context.Context, url string) (*entity.Target, error)
	List(ctx context.Context, filter TargetListFilter) ([]*entity.Target, int64, error)
	Update(ctx context.Context, target *entity.Target) error
	Archive(ctx context.Context, id string) error
	Unarchive(ctx context.Context, id string) error
	GetEnabled(ctx context.Context) ([]*entity.Target, error)
	AcquireForScrape(
		ctx context.Context,
		workerID string,
		lockDuration time.Duration,
	) (*entity.Target, error)
	ReleaseLock(
		ctx context.Context,
		targetID string,
		lastError string,
		nextScrapeAt time.Time,
	) error
	ReleaseAllLocks(ctx context.Context, workerID string) error
	UpdateLastSeen(ctx context.Context, targetID string) error

	GetDistinctNames(ctx context.Context, prefix, projectID string, limit int) ([]string, error)
	GetDistinctLabelKeys(ctx context.Context, prefix, projectID string, limit int) ([]string, error)
	GetDistinctLabelValues(
		ctx context.Context,
		key, prefix, projectID string,
		limit int,
	) ([]string, error)
}

type TargetListFilter struct {
	Enabled     *bool
	Archived    *bool
	HasProfiles *bool
	Labels      map[string]string
	ProjectID   string
	Search      string
	Status      string
	Limit       int
	Offset      int
}
