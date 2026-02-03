package entity

import (
	"time"

	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type Project struct {
	CreatedAt         time.Time
	UpdatedAt         time.Time
	ID                string
	Name              string
	Slug              string
	StorageUsedBytes  int64
	StorageLimitBytes int64
}

func NewProject(name, slug string) *Project {
	now := time.Now()
	return &Project{
		ID:        valueobject.NewID(),
		Name:      name,
		Slug:      slug,
		CreatedAt: now,
		UpdatedAt: now,
	}
}

func (p *Project) Validate() error {
	if p.Name == "" {
		return ErrInvalidProjectName
	}
	if p.Slug == "" {
		return ErrInvalidProjectSlug
	}
	return nil
}

func (p *Project) CanStoreBytes(bytes int64) bool {
	if p.StorageLimitBytes <= 0 {
		return true
	}
	return p.StorageUsedBytes+bytes <= p.StorageLimitBytes
}

func (p *Project) StorageAvailable() int64 {
	if p.StorageLimitBytes <= 0 {
		return -1
	}
	available := p.StorageLimitBytes - p.StorageUsedBytes
	if available < 0 {
		return 0
	}
	return available
}

func (p *Project) StorageUsagePercent() float64 {
	if p.StorageLimitBytes <= 0 {
		return 0
	}
	return float64(p.StorageUsedBytes) / float64(p.StorageLimitBytes) * 100
}
