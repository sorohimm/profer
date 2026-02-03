package out

import (
	"context"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type AgentTokenRepository interface {
	Create(ctx context.Context, key *entity.AgentToken) error
	GetByID(ctx context.Context, id string) (*entity.AgentToken, error)
	GetByPrefix(ctx context.Context, prefix string) ([]*entity.AgentToken, error)
	ListByProject(ctx context.Context, projectID string) ([]*entity.AgentToken, error)
	UpdateLastUsed(ctx context.Context, id string) error
	Revoke(ctx context.Context, id string) error
	Delete(ctx context.Context, id string) error
}
