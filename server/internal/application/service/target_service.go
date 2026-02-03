package service

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type TargetService struct {
	targetRepo  out.TargetRepository
	projectRepo out.ProjectRepository
	collector   out.Collector
	configHub   out.ConfigHub
}

func NewTargetService(
	targetRepo out.TargetRepository,
	projectRepo out.ProjectRepository,
	collector out.Collector,
	configHub out.ConfigHub,
) *TargetService {
	return &TargetService{
		targetRepo:  targetRepo,
		projectRepo: projectRepo,
		collector:   collector,
		configHub:   configHub,
	}
}

var _ in.TargetService = (*TargetService)(nil)

func (s *TargetService) Create(ctx context.Context, req in.CreateTargetDTO) (*entity.Target, error) {
	projectID := req.ProjectID
	if projectID == "" {
		defaultProject, err := s.projectRepo.GetDefault(ctx)
		if err != nil {
			return nil, err
		}
		projectID = defaultProject.ID
	}

	url := req.URL
	if req.Mode == entity.TargetModePush && url == "" {
		url = "push://" + projectID + "/" + req.Name
	}

	existing, err := s.targetRepo.GetByURL(ctx, url)
	if err == nil && existing != nil {
		return nil, entity.ErrTargetExists
	}

	target := entity.NewTarget(req.Name, url, projectID)

	target.Config.Headers = req.Headers
	if len(req.Profiles) > 0 {
		target.Config.Profiles = req.Profiles
	}
	target.Config.Enabled = req.Enabled
	target.Labels = req.Labels
	target.Config.ScrapeTimeoutNs = int64(req.ScrapeTimeout)
	target.Config.RetentionDays = req.RetentionDays
	target.Config.InsecureSkipVerify = req.InsecureSkipVerify
	target.Config.Mode = req.Mode

	if err := target.Validate(); err != nil {
		return nil, err
	}

	if err := s.targetRepo.Create(ctx, target); err != nil {
		return nil, err
	}

	return target, nil
}

func (s *TargetService) Get(ctx context.Context, id string) (*entity.Target, error) {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return nil, entity.ErrTargetNotFound
	}
	return target, nil
}

func (s *TargetService) List(ctx context.Context, filter in.TargetFilter) ([]*entity.Target, int, error) {
	repoFilter := out.TargetListFilter{
		Enabled:     filter.Enabled,
		Archived:    filter.Archived,
		HasProfiles: filter.HasProfiles,
		ProjectID:   filter.ProjectID,
		Search:      filter.Search,
		Status:      filter.Status,
		Labels:      filter.Labels,
		Limit:       filter.Limit,
		Offset:      filter.Offset,
	}

	if repoFilter.Limit <= 0 {
		repoFilter.Limit = 100
	}

	targets, total, err := s.targetRepo.List(ctx, repoFilter)
	if err != nil {
		return nil, 0, err
	}

	return targets, int(total), nil
}

func (s *TargetService) Update(ctx context.Context, id string, req in.UpdateTargetDTO) (*entity.Target, error) {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return nil, entity.ErrTargetNotFound
	}

	configChanged := false

	if req.Name != nil && *req.Name != "" {
		target.Name = *req.Name
		if target.Config.Mode == entity.TargetModePush {
			target.Config.URL = "push://" + target.ProjectID + "/" + target.Name
		}
	}

	if req.URL != nil && *req.URL != "" && target.Config.Mode == entity.TargetModePull {
		target.Config.URL = *req.URL
	}
	target.Config.Headers = req.Headers
	if len(req.Profiles) > 0 {
		target.Config.Profiles = req.Profiles
		configChanged = true
	}
	if req.Enabled != nil {
		target.Config.Enabled = *req.Enabled
		configChanged = true
	}
	if req.Labels != nil {
		target.Labels = req.Labels
	}
	if req.ScrapeTimeout != nil {
		target.Config.ScrapeTimeoutNs = int64(*req.ScrapeTimeout)
	}
	if req.RetentionDays != nil {
		target.Config.RetentionDays = *req.RetentionDays
	}
	if req.InsecureSkipVerify != nil {
		target.Config.InsecureSkipVerify = *req.InsecureSkipVerify
	}

	if configChanged && target.Config.Mode == entity.TargetModePush &&
		target.Config.LastCodeConfig != nil {
		target.Config.IsManualOverride = true
	}

	target.UpdatedAt = time.Now()

	if err := target.Validate(); err != nil {
		return nil, err
	}

	if err := s.targetRepo.Update(ctx, target); err != nil {
		return nil, err
	}

	s.configHub.Publish(target.ID)

	return target, nil
}

func (s *TargetService) Archive(ctx context.Context, id string) error {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return entity.ErrTargetNotFound
	}

	if err := s.targetRepo.Archive(ctx, id); err != nil {
		return err
	}

	s.configHub.Publish(target.ID)

	return nil
}

func (s *TargetService) Unarchive(ctx context.Context, id string) error {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return entity.ErrTargetNotFound
	}

	if err := s.targetRepo.Unarchive(ctx, id); err != nil {
		return err
	}

	s.configHub.Publish(target.ID)

	return nil
}

func (s *TargetService) Enable(ctx context.Context, id string) error {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return entity.ErrTargetNotFound
	}

	target.Config.Enabled = true
	target.UpdatedAt = time.Now()

	return s.targetRepo.Update(ctx, target)
}

func (s *TargetService) Disable(ctx context.Context, id string) error {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return entity.ErrTargetNotFound
	}

	target.Config.Enabled = false
	target.UpdatedAt = time.Now()

	return s.targetRepo.Update(ctx, target)
}

func (s *TargetService) TestConnection(
	ctx context.Context,
	id string,
) (*in.ConnectionTestResult, error) {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return nil, entity.ErrTargetNotFound
	}

	result, err := s.collector.TestConnection(ctx, target)
	if err != nil {
		return &in.ConnectionTestResult{
			Success: false,
			Error:   err.Error(),
		}, nil
	}

	profiles := make([]string, len(result.AvailableProfiles))
	for i, p := range result.AvailableProfiles {
		profiles[i] = string(p)
	}

	return &in.ConnectionTestResult{
		Success:      result.Reachable,
		ResponseTime: result.ResponseTime,
		StatusCode:   result.StatusCode,
		Error:        result.Error,
		Profiles:     profiles,
	}, nil
}

func (s *TargetService) TestURL(
	ctx context.Context,
	url string,
	headers map[string]string,
	insecureSkipVerify bool,
) (*in.ConnectionTestResult, error) {
	tempTarget := &entity.Target{
		Config: entity.TargetConfig{
			URL:                url,
			Headers:            headers,
			InsecureSkipVerify: insecureSkipVerify,
		},
	}

	result, err := s.collector.TestConnection(ctx, tempTarget)
	if err != nil {
		return &in.ConnectionTestResult{
			Success: false,
			Error:   err.Error(),
		}, nil
	}

	profiles := make([]string, len(result.AvailableProfiles))
	for i, p := range result.AvailableProfiles {
		profiles[i] = string(p)
	}

	return &in.ConnectionTestResult{
		Success:      result.Reachable,
		ResponseTime: result.ResponseTime,
		StatusCode:   result.StatusCode,
		Error:        result.Error,
		Profiles:     profiles,
	}, nil
}

func (s *TargetService) ResetToCodeDefaults(ctx context.Context, id string) (*entity.Target, error) {
	target, err := s.targetRepo.GetByID(ctx, id)
	if err != nil {
		return nil, entity.ErrTargetNotFound
	}

	if target.Config.LastCodeConfig == nil {
		return nil, entity.ErrNoCodeConfig
	}

	lcc := target.Config.LastCodeConfig
	target.Config.Profiles = lcc.Profiles
	target.Config.IsManualOverride = false
	target.UpdatedAt = time.Now()

	if err := s.targetRepo.Update(ctx, target); err != nil {
		return nil, err
	}

	s.configHub.Publish(target.ID)

	return target, nil
}

func (s *TargetService) GetNameSuggestions(
	ctx context.Context,
	query string,
	projectID string,
	limit int,
) ([]string, error) {
	if limit <= 0 {
		limit = 10
	}
	return s.targetRepo.GetDistinctNames(ctx, query, projectID, limit)
}

func (s *TargetService) GetLabelKeySuggestions(
	ctx context.Context,
	query string,
	projectID string,
	limit int,
) ([]string, error) {
	if limit <= 0 {
		limit = 10
	}
	return s.targetRepo.GetDistinctLabelKeys(ctx, query, projectID, limit)
}

func (s *TargetService) GetLabelValueSuggestions(
	ctx context.Context,
	key string,
	query string,
	projectID string,
	limit int,
) ([]string, error) {
	if limit <= 0 {
		limit = 10
	}
	return s.targetRepo.GetDistinctLabelValues(ctx, key, query, projectID, limit)
}
