package out

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type AccountSettingsRepository interface {
	Get(ctx context.Context) (*entity.AccountSettings, error)
	Update(ctx context.Context, settings *entity.AccountSettings) error
	UpdateStorageUsed(ctx context.Context, deltaBytes int64) error
}
