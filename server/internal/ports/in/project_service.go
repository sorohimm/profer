package in

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type ProjectService interface {
	Create(ctx context.Context, req CreateProject) (*entity.Project, error)
	GetByID(ctx context.Context, id string) (*entity.Project, error)
	List(ctx context.Context) ([]*entity.Project, error)
	Update(ctx context.Context, id string, req UpdateProject) (*entity.Project, error)
	Delete(ctx context.Context, id string) error
}

type CreateProject struct {
	Name string
	Slug string
}

type UpdateProject struct {
	Name string
	Slug string
}
