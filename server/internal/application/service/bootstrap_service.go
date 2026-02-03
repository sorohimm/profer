package service

import (
	"context"
	"errors"
	"fmt"

	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/security"
)

type BootstrapResult struct {
	DefaultProject *entity.Project
	InitialAPIKey  *security.GeneratedKey
	CreatedNewKey  bool
}

type BootstrapService struct {
	projectRepo out.ProjectRepository
	apiKeyRepo  out.AgentTokenRepository
	logger      *logger.Logger
}

func NewBootstrapService(
	projectRepo out.ProjectRepository,
	apiKeyRepo out.AgentTokenRepository,
	log *logger.Logger,
) *BootstrapService {
	if log == nil {
		log = logger.NewNop()
	}
	return &BootstrapService{
		projectRepo: projectRepo,
		apiKeyRepo:  apiKeyRepo,
		logger:      log,
	}
}

func (s *BootstrapService) Bootstrap(ctx context.Context) (*BootstrapResult, error) {
	result := &BootstrapResult{}

	project, err := s.ensureDefaultProject(ctx)
	if err != nil {
		return nil, fmt.Errorf("bootstrap: failed to ensure default project: %w", err)
	}
	result.DefaultProject = project

	keys, err := s.apiKeyRepo.ListByProject(ctx, project.ID)
	if err != nil {
		return nil, fmt.Errorf("bootstrap: failed to list API keys: %w", err)
	}

	if len(keys) == 0 {
		genKey, err := s.createInitialAPIKey(ctx, project.ID)
		if err != nil {
			return nil, fmt.Errorf("bootstrap: failed to create initial API key: %w", err)
		}
		result.InitialAPIKey = genKey
		result.CreatedNewKey = true

		s.logger.Info("bootstrap: created initial API key",
			zap.String("project_id", project.ID),
			zap.String("key_prefix", genKey.KeyPrefix),
		)
	}

	return result, nil
}

func (s *BootstrapService) ensureDefaultProject(ctx context.Context) (*entity.Project, error) {
	project, err := s.projectRepo.GetDefault(ctx)
	if err == nil {
		return project, nil
	}

	if errors.Is(err, entity.ErrProjectNotFound) {
		project = entity.NewProject("Default", "default")

		if err := s.projectRepo.Create(ctx, project); err != nil {
			return nil, fmt.Errorf("failed to create default project: %w", err)
		}

		s.logger.Info("bootstrap: created default project", zap.String("id", project.ID))
		return project, nil
	}

	return nil, err
}

func (s *BootstrapService) createInitialAPIKey(
	ctx context.Context,
	projectID string,
) (*security.GeneratedKey, error) {
	genKey, err := security.GenerateToken()
	if err != nil {
		return nil, fmt.Errorf("failed to generate API key: %w", err)
	}

	apiKey := entity.NewAgentToken(projectID, "Initial Key", genKey.KeyHash, genKey.KeyPrefix)

	if err := s.apiKeyRepo.Create(ctx, apiKey); err != nil {
		return nil, fmt.Errorf("failed to store API key: %w", err)
	}

	return genKey, nil
}

func (s *BootstrapService) CreateAPIKey(
	ctx context.Context,
	projectID, name string,
) (*security.GeneratedKey, error) {
	_, err := s.projectRepo.GetByID(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("project not found: %w", err)
	}

	genKey, err := security.GenerateToken()
	if err != nil {
		return nil, fmt.Errorf("failed to generate API key: %w", err)
	}

	apiKey := entity.NewAgentToken(projectID, name, genKey.KeyHash, genKey.KeyPrefix)

	if err := s.apiKeyRepo.Create(ctx, apiKey); err != nil {
		return nil, fmt.Errorf("failed to store API key: %w", err)
	}

	s.logger.Info("bootstrap: created API key",
		zap.String("project_id", projectID),
		zap.String("name", name),
		zap.String("key_prefix", genKey.KeyPrefix),
	)

	return genKey, nil
}
