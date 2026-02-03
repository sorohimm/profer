package in

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

type TargetService interface {
	Create(ctx context.Context, req CreateTargetDTO) (*entity.Target, error)
	Get(ctx context.Context, id string) (*entity.Target, error)
	List(ctx context.Context, filter TargetFilter) ([]*entity.Target, int, error)
	Update(ctx context.Context, id string, req UpdateTargetDTO) (*entity.Target, error)
	Archive(ctx context.Context, id string) error
	Unarchive(ctx context.Context, id string) error
	Enable(ctx context.Context, id string) error
	Disable(ctx context.Context, id string) error
	TestConnection(ctx context.Context, id string) (*ConnectionTestResult, error)
	TestURL(ctx context.Context, url string, headers map[string]string, insecureSkipVerify bool) (*ConnectionTestResult, error)
	// ResetToCodeDefaults TODO: frontend support
	ResetToCodeDefaults(ctx context.Context, id string) (*entity.Target, error)
	GetNameSuggestions(ctx context.Context, query, projectID string, limit int) ([]string, error)
	GetLabelKeySuggestions(ctx context.Context, query, projectID string, limit int) ([]string, error)
	GetLabelValueSuggestions(ctx context.Context, key, query, projectID string, limit int) ([]string, error)
}

type CreateTargetDTO struct {
	Labels             map[string]string
	Profiles           map[string]entity.ProfileSettings
	Headers            map[string]string
	Mode               entity.TargetMode
	Name               string
	URL                string
	ProjectID          string
	ScrapeTimeout      time.Duration
	RetentionDays      int
	Enabled            bool
	InsecureSkipVerify bool
}

type UpdateTargetDTO struct {
	Labels             map[string]string
	Profiles           map[string]entity.ProfileSettings
	URL                *string
	Headers            map[string]string
	Enabled            *bool
	Name               *string
	ScrapeTimeout      *time.Duration
	RetentionDays      *int
	InsecureSkipVerify *bool
}

type TargetFilter struct {
	Enabled     *bool
	Archived    *bool
	HasProfiles *bool
	Labels      map[string]string
	ProjectID   string
	Search      string
	Status      string
	Limit       int
	Offset      int
}

type ConnectionTestResult struct {
	Error        string
	Profiles     []string
	ResponseTime time.Duration
	StatusCode   int
	Success      bool
}
