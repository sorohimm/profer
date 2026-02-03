package out

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type ProfileRepository interface {
	Create(ctx context.Context, profile *entity.Profile) error
	GetByID(ctx context.Context, id string) (*entity.Profile, error)
	List(ctx context.Context, filter ProfileListFilter) (*ProfileListResult, error)
	Delete(ctx context.Context, id string) error
	DeleteByTargetID(ctx context.Context, targetID string) error
	GetLatestByTarget(
		ctx context.Context,
		targetID string,
		profileType valueobject.ProfileType,
	) (*entity.Profile, error)
	CleanupOldProfiles(ctx context.Context, before time.Time) (int64, error)
}

type TimeInterval struct {
	StartTime time.Time
	EndTime   time.Time
	ID        string
}

type ProfileListFilter struct {
	StartTime    *time.Time
	EndTime      *time.Time
	TargetID     string
	ProfileTypes []valueobject.ProfileType
	Intervals    []TimeInterval
	Limit        int
	Offset       int
}

type ProfileListResult struct {
	IntervalCounts map[string]int64
	Profiles       []*entity.Profile
	Total          int64
}
