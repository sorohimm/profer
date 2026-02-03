package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type AccountSettingsRepository struct {
	db *sql.DB
}

func NewAccountSettingsRepository(db *sql.DB) *AccountSettingsRepository {
	return &AccountSettingsRepository{db: db}
}

var _ out.AccountSettingsRepository = (*AccountSettingsRepository)(nil)

func (r *AccountSettingsRepository) Get(ctx context.Context) (*entity.AccountSettings, error) {
	query := `
		SELECT id, total_storage_limit_bytes, total_storage_used_bytes, created_at, updated_at
		FROM storage_settings
		WHERE id = 'default'
	`

	var settings entity.AccountSettings
	var createdAtStr, updatedAtStr string
	err := r.db.QueryRowContext(ctx, query).Scan(
		&settings.ID,
		&settings.TotalStorageLimitBytes,
		&settings.TotalStorageUsedBytes,
		&createdAtStr,
		&updatedAtStr,
	)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, entity.ErrAccountSettingsNotFound
	}
	if err != nil {
		return nil, err
	}

	settings.CreatedAt, _ = time.Parse("2006-01-02 15:04:05", createdAtStr)
	settings.UpdatedAt, _ = time.Parse("2006-01-02 15:04:05", updatedAtStr)

	return &settings, nil
}

func (r *AccountSettingsRepository) Update(
	ctx context.Context,
	settings *entity.AccountSettings,
) error {
	query := `
		UPDATE storage_settings
		SET total_storage_limit_bytes = ?, updated_at = ?
		WHERE id = 'default'
	`

	_, err := r.db.ExecContext(ctx, query,
		settings.TotalStorageLimitBytes,
		time.Now(),
	)

	return err
}

func (r *AccountSettingsRepository) UpdateStorageUsed(ctx context.Context, deltaBytes int64) error {
	query := `
		UPDATE storage_settings
		SET total_storage_used_bytes = total_storage_used_bytes + ?, updated_at = datetime('now')
		WHERE id = 'default'
	`
	_, err := r.db.ExecContext(ctx, query, deltaBytes)
	return err
}
