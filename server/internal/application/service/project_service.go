package service

import (
	"context"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type ProjectService struct {
	projectRepo out.ProjectRepository
	logger      *logger.Logger
}

func NewProjectService(projectRepo out.ProjectRepository, log *logger.Logger) *ProjectService {
	if log == nil {
		log = logger.NewNop()
	}
	return &ProjectService{
		projectRepo: projectRepo,
		logger:      log,
	}
}

var _ in.ProjectService = (*ProjectService)(nil)

func (s *ProjectService) Create(
	ctx context.Context,
	req in.CreateProject,
) (*entity.Project, error) {
	if req.Name == "" {
		return nil, entity.ErrInvalidProjectName
	}

	slug := req.Slug
	if slug == "" {
		slug = generateSlug(req.Name)
	}

	existing, err := s.projectRepo.GetBySlug(ctx, slug)
	if err == nil && existing != nil {
		return nil, entity.ErrProjectExists
	}

	project := entity.NewProject(req.Name, slug)

	if err := s.projectRepo.Create(ctx, project); err != nil {
		return nil, fmt.Errorf("failed to create project: %w", err)
	}

	return project, nil
}

func (s *ProjectService) GetByID(ctx context.Context, id string) (*entity.Project, error) {
	return s.projectRepo.GetByID(ctx, id)
}

func (s *ProjectService) List(ctx context.Context) ([]*entity.Project, error) {
	return s.projectRepo.List(ctx)
}

func (s *ProjectService) Update(
	ctx context.Context,
	id string,
	req in.UpdateProject,
) (*entity.Project, error) {
	project, err := s.projectRepo.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}

	if req.Name != "" {
		project.Name = req.Name
	}
	if req.Slug != "" {
		existing, err := s.projectRepo.GetBySlug(ctx, req.Slug)
		if err == nil && existing != nil && existing.ID != id {
			return nil, entity.ErrProjectExists
		}
		project.Slug = req.Slug
	}

	project.UpdatedAt = time.Now()

	if err := s.projectRepo.Update(ctx, project); err != nil {
		return nil, fmt.Errorf("failed to update project: %w", err)
	}

	return project, nil
}

func (s *ProjectService) Delete(ctx context.Context, id string) error {
	if id == "default" {
		return fmt.Errorf("cannot delete the default project")
	}

	return s.projectRepo.Delete(ctx, id)
}

func generateSlug(name string) string {
	slug := strings.ToLower(name)
	slug = strings.ReplaceAll(slug, " ", "-")
	reg := regexp.MustCompile(`[^a-z0-9-]`)
	slug = reg.ReplaceAllString(slug, "")
	return slug
}
