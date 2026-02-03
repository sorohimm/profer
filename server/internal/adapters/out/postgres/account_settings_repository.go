package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type AccountSettingsRepository struct {
	pool *pgxpool.Pool
}

func NewAccountSettingsRepository(pool *pgxpool.Pool) *AccountSettingsRepository {
	return &AccountSettingsRepository{pool: pool}
}

var _ out.AccountSettingsRepository = (*AccountSettingsRepository)(nil)

func (r *AccountSettingsRepository) Get(ctx context.Context) (*entity.AccountSettings, error) {
	query := `
		SELECT id, total_storage_limit_bytes, total_storage_used_bytes, created_at, updated_at
		FROM storage_settings
		WHERE id = 'default'
	`

	var settings entity.AccountSettings
	err := r.pool.QueryRow(ctx, query).Scan(
		&settings.ID,
		&settings.TotalStorageLimitBytes,
		&settings.TotalStorageUsedBytes,
		&settings.CreatedAt,
		&settings.UpdatedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, entity.ErrAccountSettingsNotFound
	}
	if err != nil {
		return nil, err
	}

	return &settings, nil
}

func (r *AccountSettingsRepository) Update(
	ctx context.Context,
	settings *entity.AccountSettings,
) error {
	query := `
		UPDATE storage_settings
		SET total_storage_limit_bytes = $1, updated_at = $2
		WHERE id = 'default'
	`

	_, err := r.pool.Exec(ctx, query,
		settings.TotalStorageLimitBytes,
		time.Now(),
	)

	return err
}

func (r *AccountSettingsRepository) UpdateStorageUsed(ctx context.Context, deltaBytes int64) error {
	query := `
		UPDATE storage_settings
		SET total_storage_used_bytes = total_storage_used_bytes + $1, updated_at = NOW()
		WHERE id = 'default'
	`
	_, err := r.pool.Exec(ctx, query, deltaBytes)
	return err
}
