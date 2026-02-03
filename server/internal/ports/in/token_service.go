package in

import "context"

type AgentTokenService interface {
	Create(ctx context.Context, req CreateTokenDTO) (*CreateTokenResult, error)
	ListByProject(ctx context.Context, projectID string) ([]*TokenData, error)
	Revoke(ctx context.Context, id string) error
	Delete(ctx context.Context, id string) error
}

type CreateTokenDTO struct {
	ProjectID string
	Name      string
}

type CreateTokenResult struct {
	ID        string
	Name      string
	PlainKey  string
	KeyPrefix string
}

type TokenData struct {
	ID         string
	ProjectID  string
	Name       string
	KeyPrefix  string
	LastUsedAt *string
	CreatedAt  string
	IsRevoked  bool
}
