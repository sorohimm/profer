package sqlite

import (
	"context"
	"database/sql"
	"errors"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type ProjectRepository struct {
	db *sql.DB
}

func NewProjectRepository(db *sql.DB) *ProjectRepository {
	return &ProjectRepository{db: db}
}

var _ out.ProjectRepository = (*ProjectRepository)(nil)

func (r *ProjectRepository) Create(ctx context.Context, project *entity.Project) error {
	query := `
		INSERT INTO projects (id, name, slug, storage_used_bytes, storage_limit_bytes, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`

	_, err := r.db.ExecContext(ctx, query,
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
		WHERE id = ?
	`

	var project entity.Project
	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&project.ID,
		&project.Name,
		&project.Slug,
		&project.StorageUsedBytes,
		&project.StorageLimitBytes,
		&project.CreatedAt,
		&project.UpdatedAt,
	)

	if errors.Is(err, sql.ErrNoRows) {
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
		WHERE slug = ?
	`

	var project entity.Project
	err := r.db.QueryRowContext(ctx, query, slug).Scan(
		&project.ID,
		&project.Name,
		&project.Slug,
		&project.StorageUsedBytes,
		&project.StorageLimitBytes,
		&project.CreatedAt,
		&project.UpdatedAt,
	)

	if errors.Is(err, sql.ErrNoRows) {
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

	rows, err := r.db.QueryContext(ctx, query)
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
		SET name = ?, slug = ?, storage_limit_bytes = ?, updated_at = ?
		WHERE id = ?
	`

	_, err := r.db.ExecContext(ctx, query,
		project.Name,
		project.Slug,
		project.StorageLimitBytes,
		project.UpdatedAt,
		project.ID,
	)

	return err
}

func (r *ProjectRepository) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM projects WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, id)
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
		SET storage_used_bytes = storage_used_bytes + ?, updated_at = datetime('now')
		WHERE id = ?
	`
	_, err := r.db.ExecContext(ctx, query, deltaBytes, projectID)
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
		LIMIT ?
	`

	rows, err := r.db.QueryContext(ctx, query, limit)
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
