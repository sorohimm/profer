package out

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type DashboardSettingsRepository interface {
	GetByTargetID(ctx context.Context, targetID string) (*entity.DashboardSettings, error)

	Upsert(ctx context.Context, settings *entity.DashboardSettings) error

	Delete(ctx context.Context, targetID string) error
}
