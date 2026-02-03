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

type AgentTokenRepository struct {
	pool *pgxpool.Pool
}

func NewAgentTokenRepository(pool *pgxpool.Pool) *AgentTokenRepository {
	return &AgentTokenRepository{pool: pool}
}

var _ out.AgentTokenRepository = (*AgentTokenRepository)(nil)

func (r *AgentTokenRepository) Create(ctx context.Context, key *entity.AgentToken) error {
	query := `
		INSERT INTO api_tokens (id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`

	_, err := r.pool.Exec(ctx, query,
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

func (r *AgentTokenRepository) GetByID(ctx context.Context, id string) (*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE id = $1
	`

	return r.scanToken(r.pool.QueryRow(ctx, query, id))
}

func (r *AgentTokenRepository) GetByPrefix(
	ctx context.Context,
	prefix string,
) ([]*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE key_prefix = $1 AND revoked_at IS NULL
	`

	rows, err := r.pool.Query(ctx, query, prefix)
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

func (r *AgentTokenRepository) ListByProject(
	ctx context.Context,
	projectID string,
) ([]*entity.AgentToken, error) {
	query := `
		SELECT id, project_id, name, key_hash, key_prefix, last_used_at, expires_at, created_at, revoked_at
		FROM api_tokens
		WHERE project_id = $1
		ORDER BY created_at DESC
	`

	rows, err := r.pool.Query(ctx, query, projectID)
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

func (r *AgentTokenRepository) UpdateLastUsed(ctx context.Context, id string) error {
	query := `UPDATE api_tokens SET last_used_at = $2 WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id, time.Now())

	return err
}

func (r *AgentTokenRepository) Revoke(ctx context.Context, id string) error {
	query := `UPDATE api_tokens SET revoked_at = $2 WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id, time.Now())

	return err
}

func (r *AgentTokenRepository) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM api_tokens WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id)

	return err
}

func (*AgentTokenRepository) scanToken(row pgx.Row) (*entity.AgentToken, error) {
	var key entity.AgentToken
	var lastUsedAt, expiresAt, revokedAt *time.Time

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

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, entity.ErrAPIKeyNotFound
	}
	if err != nil {
		return nil, err
	}

	key.LastUsedAt = lastUsedAt
	key.ExpiresAt = expiresAt
	key.RevokedAt = revokedAt

	return &key, nil
}

func (*AgentTokenRepository) scanAPIKeyFromRows(rows pgx.Rows) (*entity.AgentToken, error) {
	var key entity.AgentToken
	var lastUsedAt, expiresAt, revokedAt *time.Time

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

	key.LastUsedAt = lastUsedAt
	key.ExpiresAt = expiresAt
	key.RevokedAt = revokedAt

	return &key, nil
}
