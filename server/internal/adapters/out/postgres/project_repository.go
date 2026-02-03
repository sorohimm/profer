package postgres

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type ProjectRepository struct {
	pool *pgxpool.Pool
}

func NewProjectRepository(pool *pgxpool.Pool) *ProjectRepository {
	return &ProjectRepository{pool: pool}
}

var _ out.ProjectRepository = (*ProjectRepository)(nil)

func (r *ProjectRepository) Create(ctx context.Context, project *entity.Project) error {
	query := `
		INSERT INTO projects (id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`

	_, err := r.pool.Exec(ctx, query,
		project.ID,
		project.Name,
		project.Slug,
		project.StorageUsedBytes,
		project.StorageLimitBytes,
		project.CreatedAt,
		project.UpdatedAt,
	)

	return err
}

func (r *ProjectRepository) GetByID(ctx context.Context, id string) (*entity.Project, error) {
	query := `
		SELECT id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at
		FROM projects
		WHERE id = $1
	`

	var project entity.Project
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&project.ID,
		&project.Name,
		&project.Slug,
		&project.StorageUsedBytes,
		&project.StorageLimitBytes,
		&project.CreatedAt,
		&project.UpdatedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, entity.ErrProjectNotFound
	}
	if err != nil {
		return nil, err
	}

	return &project, nil
}

func (r *ProjectRepository) GetBySlug(ctx context.Context, slug string) (*entity.Project, error) {
	query := `
		SELECT id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at
		FROM projects
		WHERE slug = $1
	`

	var project entity.Project
	err := r.pool.QueryRow(ctx, query, slug).Scan(
		&project.ID,
		&project.Name,
		&project.Slug,
		&project.StorageUsedBytes,
		&project.StorageLimitBytes,
		&project.CreatedAt,
		&project.UpdatedAt,
	)

	if errors.Is(err, pgx.ErrNoRows) {
		return nil, entity.ErrProjectNotFound
	}
	if err != nil {
		return nil, err
	}

	return &project, nil
}

func (r *ProjectRepository) List(ctx context.Context) ([]*entity.Project, error) {
	query := `
		SELECT id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at
		FROM projects
		ORDER BY created_at DESC
	`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var projects []*entity.Project
	for rows.Next() {
		var project entity.Project
		if err := rows.Scan(
			&project.ID,
			&project.Name,
			&project.Slug,
			&project.StorageUsedBytes,
			&project.StorageLimitBytes,
			&project.CreatedAt,
			&project.UpdatedAt,
		); err != nil {
			return nil, err
		}
		projects = append(projects, &project)
	}

	return projects, rows.Err()
}

func (r *ProjectRepository) Update(ctx context.Context, project *entity.Project) error {
	query := `
		UPDATE projects
		SET name = $2, slug = $3, storage_limit_bytes = $4, updated_at = $5
		WHERE id = $1
	`

	_, err := r.pool.Exec(ctx, query,
		project.ID,
		project.Name,
		project.Slug,
		project.StorageLimitBytes,
		project.UpdatedAt,
	)

	return err
}

func (r *ProjectRepository) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM projects WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id)
	return err
}

func (r *ProjectRepository) GetDefault(ctx context.Context) (*entity.Project, error) {
	return r.GetBySlug(ctx, "default")
}

func (r *ProjectRepository) UpdateStorageUsed(
	ctx context.Context,
	projectID string,
	deltaBytes int64,
) error {
	query := `
		UPDATE projects
		SET storage_used_bytes = storage_used_bytes + $2, updated_at = NOW()
		WHERE id = $1
	`
	_, err := r.pool.Exec(ctx, query, projectID, deltaBytes)
	return err
}

func (r *ProjectRepository) GetTopByStorage(
	ctx context.Context,
	limit int,
) ([]*entity.Project, error) {
	query := `
		SELECT id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at
		FROM projects
		WHERE storage_used_bytes > 0
		ORDER BY storage_used_bytes DESC
		LIMIT $1
	`

	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var projects []*entity.Project
	for rows.Next() {
		var project entity.Project
		if err := rows.Scan(
			&project.ID,
			&project.Name,
			&project.Slug,
			&project.StorageUsedBytes,
			&project.StorageLimitBytes,
			&project.CreatedAt,
			&project.UpdatedAt,
		); err != nil {
			return nil, err
		}
		projects = append(projects, &project)
	}

	return projects, rows.Err()
}
