package entity

import (
	"time"

	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type AgentToken struct {
	CreatedAt  time.Time
	LastUsedAt *time.Time
	ExpiresAt  *time.Time
	RevokedAt  *time.Time
	ID         string
	ProjectID  string
	Name       string
	KeyHash    string
	KeyPrefix  string
}

func NewAgentToken(projectID, name, keyHash, keyPrefix string) *AgentToken {
	return &AgentToken{
		ID:        valueobject.NewID(),
		ProjectID: projectID,
		Name:      name,
		KeyHash:   keyHash,
		KeyPrefix: keyPrefix,
		CreatedAt: time.Now(),
	}
}

func (k *AgentToken) IsExpired() bool {
	if k.ExpiresAt == nil {
		return false
	}
	return time.Now().After(*k.ExpiresAt)
}

func (k *AgentToken) IsRevoked() bool {
	return k.RevokedAt != nil
}

func (k *AgentToken) IsValid() bool {
	return !k.IsExpired() && !k.IsRevoked()
}

func (k *AgentToken) Validate() error {
	if k.ProjectID == "" {
		return ErrInvalidAPIKeyProjectID
	}
	if k.Name == "" {
		return ErrInvalidTokenName
	}
	if k.KeyHash == "" {
		return ErrInvalidAPIKeyHash
	}
	return nil
}
