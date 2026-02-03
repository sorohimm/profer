package service

import (
	"context"
	"fmt"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/security"
)

type AgentTokenService struct {
	tokenRepo   out.AgentTokenRepository
	projectRepo out.ProjectRepository
	logger      *logger.Logger
}

func NewAgentTokenService(
	tokenRepo out.AgentTokenRepository,
	projectRepo out.ProjectRepository,
	log *logger.Logger,
) *AgentTokenService {
	if log == nil {
		log = logger.NewNop()
	}
	return &AgentTokenService{
		tokenRepo:   tokenRepo,
		projectRepo: projectRepo,
		logger:      log,
	}
}

var _ in.AgentTokenService = (*AgentTokenService)(nil)

func (s *AgentTokenService) Create(
	ctx context.Context,
	req in.CreateTokenDTO,
) (*in.CreateTokenResult, error) {
	_, err := s.projectRepo.GetByID(ctx, req.ProjectID)
	if err != nil {
		return nil, fmt.Errorf("project not found: %w", err)
	}

	if req.Name == "" {
		return nil, entity.ErrInvalidTokenName
	}

	genToken, err := security.GenerateToken()
	if err != nil {
		return nil, fmt.Errorf("failed to generate agent tokent: %w", err)
	}

	token := entity.NewAgentToken(req.ProjectID, req.Name, genToken.KeyHash, genToken.KeyPrefix)

	if err := s.tokenRepo.Create(ctx, token); err != nil {
		return nil, fmt.Errorf("failed to store agent token: %w", err)
	}

	return &in.CreateTokenResult{
		ID:        token.ID,
		Name:      token.Name,
		PlainKey:  genToken.PlainKey,
		KeyPrefix: genToken.KeyPrefix,
	}, nil
}

func (s *AgentTokenService) ListByProject(
	ctx context.Context,
	projectID string,
) ([]*in.TokenData, error) {
	keys, err := s.tokenRepo.ListByProject(ctx, projectID)
	if err != nil {
		return nil, err
	}

	result := make([]*in.TokenData, len(keys))
	for i, key := range keys {
		var lastUsed *string
		if key.LastUsedAt != nil {
			t := key.LastUsedAt.Format(time.RFC3339)
			lastUsed = &t
		}

		result[i] = &in.TokenData{
			ID:         key.ID,
			ProjectID:  key.ProjectID,
			Name:       key.Name,
			KeyPrefix:  key.KeyPrefix,
			LastUsedAt: lastUsed,
			CreatedAt:  key.CreatedAt.Format(time.RFC3339),
			IsRevoked:  key.IsRevoked(),
		}
	}

	return result, nil
}

func (s *AgentTokenService) Revoke(ctx context.Context, id string) error {
	return s.tokenRepo.Revoke(ctx, id)
}

func (s *AgentTokenService) Delete(ctx context.Context, id string) error {
	return s.tokenRepo.Delete(ctx, id)
}
