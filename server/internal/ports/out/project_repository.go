package out

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type ProjectRepository interface {
	Create(ctx context.Context, project *entity.Project) error
	GetByID(ctx context.Context, id string) (*entity.Project, error)
	GetBySlug(ctx context.Context, slug string) (*entity.Project, error)
	List(ctx context.Context) ([]*entity.Project, error)
	Update(ctx context.Context, project *entity.Project) error
	Delete(ctx context.Context, id string) error
	GetDefault(ctx context.Context) (*entity.Project, error)
	UpdateStorageUsed(ctx context.Context, projectID string, deltaBytes int64) error
	GetTopByStorage(ctx context.Context, limit int) ([]*entity.Project, error)
}
