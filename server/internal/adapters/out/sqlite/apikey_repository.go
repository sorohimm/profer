package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type TokenRepository struct {
	db *sql.DB
}

func NewTokenRepository(db *sql.DB) *TokenRepository {
	return &TokenRepository{db: db}
}

var _ out.AgentTokenRepository = (*TokenRepository)(nil)

func (r *TokenRepository) Create(ctx context.Context, key *entity.AgentToken) error {
	query := `
		INSERT INTO api_tokens (id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
	`

	_, err := r.db.ExecContext(ctx, query,
		key.ID,
		key.ProjectID,
		key.Name,
		key.KeyHash,
		key.KeyPrefix,
		key.LastUsedAt,
		key.ExpiresAt,
		key.CreatedAt,
		key.RevokedAt,
	)

	return err
}

func (r *TokenRepository) GetByID(ctx context.Context, id string) (*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE id = ?
	`

	return r.scanToken(r.db.QueryRowContext(ctx, query, id))
}

func (r *TokenRepository) GetByPrefix(
	ctx context.Context,
	prefix string,
) ([]*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE key_prefix = ? AND revoked_at IS NULL
	`

	rows, err := r.db.QueryContext(ctx, query, prefix)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var keys []*entity.AgentToken
	for rows.Next() {
		key, err := r.scanAPIKeyFromRows(rows)
		if err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}

	return keys, rows.Err()
}

func (r *TokenRepository) ListByProject(
	ctx context.Context,
	projectID string,
) ([]*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE project_id = ?
		ORDER BY created_at DESC
	`

	rows, err := r.db.QueryContext(ctx, query, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var keys []*entity.AgentToken
	for rows.Next() {
		key, err := r.scanAPIKeyFromRows(rows)
		if err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}

	return keys, rows.Err()
}

func (r *TokenRepository) UpdateLastUsed(ctx context.Context, id string) error {
	query := `UPDATE api_tokens SET last_used_at = ? WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, time.Now(), id)
	return err
}

func (r *TokenRepository) Revoke(ctx context.Context, id string) error {
	query := `UPDATE api_tokens SET revoked_at = ? WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, time.Now(), id)
	return err
}

func (r *TokenRepository) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM api_tokens WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

func (r *TokenRepository) scanToken(row *sql.Row) (*entity.AgentToken, error) {
	var key entity.AgentToken
	var lastUsedAt, expiresAt, revokedAt sql.NullTime

	err := row.Scan(
		&key.ID,
		&key.ProjectID,
		&key.Name,
		&key.KeyHash,
		&key.KeyPrefix,
		&lastUsedAt,
		&expiresAt,
		&key.CreatedAt,
		&revokedAt,
	)

	if errors.Is(err, sql.ErrNoRows) {
		return nil, entity.ErrAPIKeyNotFound
	}
	if err != nil {
		return nil, err
	}

	if lastUsedAt.Valid {
		key.LastUsedAt = &lastUsedAt.Time
	}
	if expiresAt.Valid {
		key.ExpiresAt = &expiresAt.Time
	}
	if revokedAt.Valid {
		key.RevokedAt = &revokedAt.Time
	}

	return &key, nil
}

func (r *TokenRepository) scanAPIKeyFromRows(rows *sql.Rows) (*entity.AgentToken, error) {
	var key entity.AgentToken
	var lastUsedAt, expiresAt, revokedAt sql.NullTime

	err := rows.Scan(
		&key.ID,
		&key.ProjectID,
		&key.Name,
		&key.KeyHash,
		&key.KeyPrefix,
		&lastUsedAt,
		&expiresAt,
		&key.CreatedAt,
		&revokedAt,
	)

	if err != nil {
		return nil, err
	}

	if lastUsedAt.Valid {
		key.LastUsedAt = &lastUsedAt.Time
	}
	if expiresAt.Valid {
		key.ExpiresAt = &expiresAt.Time
	}
	if revokedAt.Valid {
		key.RevokedAt = &revokedAt.Time
	}

	return &key, nil
}
