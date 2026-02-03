package handlers

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/pkg/pointer"
)

type Validatable interface {
	Bind(r *http.Request) error
	Validate() error
}

type idRequest struct {
	ID string
}

func (r *idRequest) Bind(req *http.Request) error {
	r.ID = chi.URLParam(req, "id")
	return nil
}

func (r *idRequest) Validate() error {
	if r.ID == "" {
		return errors.New("id is required")
	}
	return nil
}

type keyIDRequest struct {
	KeyID string
}

func (r *keyIDRequest) Bind(req *http.Request) error {
	r.KeyID = chi.URLParam(req, "keyId")
	return nil
}

func (r *keyIDRequest) Validate() error {
	if r.KeyID == "" {
		return errors.New("key id is required")
	}
	return nil
}

func parseIntParam(s string, minVal, maxVal int) (int, error) {
	v, err := strconv.Atoi(s)
	if err != nil {
		return 0, err
	}
	if v < minVal {
		v = minVal
	}
	if v > maxVal {
		v = maxVal
	}
	return v, nil
}

type listTargetsRequest struct {
	Labels      map[string]string
	Enabled     *bool
	Archived    *bool
	HasProfiles *bool
	Search      string
	ProjectID   string
	Status      string
	Limit       int
	Offset      int
}

func (r *listTargetsRequest) Bind(req *http.Request) error {
	q := req.URL.Query()

	r.Search = q.Get("search")
	r.ProjectID = q.Get("projectId")
	r.Status = q.Get("status")
	r.Limit = 50
	r.Offset = 0

	if enabledStr := q.Get("enabled"); enabledStr != "" {
		r.Enabled = pointer.To(enabledStr == "true")
	}

	if archivedStr := q.Get("archived"); archivedStr != "" {
		r.Archived = pointer.To(archivedStr == "true")
	}

	if hasProfilesStr := q.Get("hasProfiles"); hasProfilesStr != "" {
		r.HasProfiles = pointer.To(hasProfilesStr == "true")
	}

	if labelsStr := q.Get("labels"); labelsStr != "" {
		var labels map[string]string
		if err := json.Unmarshal([]byte(labelsStr), &labels); err == nil && len(labels) > 0 {
			r.Labels = labels
		}
	}

	if limitStr := q.Get("limit"); limitStr != "" {
		if limit, err := strconv.Atoi(limitStr); err == nil && limit > 0 {
			r.Limit = limit
		}
	}

	if offsetStr := q.Get("offset"); offsetStr != "" {
		if offset, err := strconv.Atoi(offsetStr); err == nil && offset >= 0 {
			r.Offset = offset
		}
	}

	return nil
}

func (r *listTargetsRequest) Validate() error {
	if r.Limit > 100 {
		return errors.New("limit should be between 1 and 100")
	}
	return nil
}

type ProfileSettingsRequest struct {
	Enabled           *bool  `json:"enabled,omitempty"`
	Rate              *int   `json:"rate,omitempty"`
	ForceGCBeforeHeap *bool  `json:"forceGCBeforeHeap,omitempty"`
	Delta             *bool  `json:"delta,omitempty"`
	Interval          string `json:"interval,omitempty"`
	Duration          string `json:"duration,omitempty"`
	Debug             int    `json:"debug,omitempty"`
}

type TargetRequest struct {
	InsecureSkipVerify *bool                             `json:"insecureSkipVerify,omitempty"`
	RetentionDays      *int                              `json:"retentionDays,omitempty"`
	Headers            map[string]string                 `json:"headers,omitempty"`
	Enabled            *bool                             `json:"enabled,omitempty"`
	Labels             map[string]string                 `json:"labels,omitempty"`
	Profiles           map[string]ProfileSettingsRequest `json:"profiles,omitempty"`
	ScrapeTimeout      string                            `json:"scrapeTimeout,omitempty"`
	ProjectID          string                            `json:"projectId,omitempty"`
	URL                string                            `json:"url"`
	Name               string                            `json:"name"`
	Mode               string                            `json:"mode,omitempty"`
}

type createTargetRequest struct {
	TargetRequest
}

func (r *createTargetRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.TargetRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *createTargetRequest) Validate() error {
	if r.Name == "" {
		return errors.New("name is required")
	}
	hasEnabled := false
	for _, ps := range r.Profiles {
		if ps.Enabled != nil && *ps.Enabled {
			hasEnabled = true
			break
		}
	}
	if !hasEnabled {
		return errors.New("at least one profile type must be enabled")
	}

	return validateTargetRequest(&r.TargetRequest)
}

type updateTargetRequest struct {
	ID string
	TargetRequest
}

func (r *updateTargetRequest) Bind(req *http.Request) error {
	r.ID = chi.URLParam(req, "id")
	if err := json.NewDecoder(req.Body).Decode(&r.TargetRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *updateTargetRequest) Validate() error {
	if r.ID == "" {
		return errors.New("id is required")
	}
	return validateTargetRequest(&r.TargetRequest)
}

var targetNameRegex = regexp.MustCompile(`^[a-zA-Z0-9\-_]+$`)

func validateTargetRequest(r *TargetRequest) error {
	if r.Name != "" {
		if len(r.Name) > 128 {
			return errors.New("name must not exceed 128 characters")
		}
		if !targetNameRegex.MatchString(r.Name) {
			return errors.New("name must contain only letters, numbers, hyphens and underscores")
		}
	}

	if r.Mode != "" && r.Mode != "pull" && r.Mode != "push" {
		return errors.New("mode must be 'pull' or 'push'")
	}

	if r.Mode == "pull" && r.URL == "" {
		return errors.New("url is required for pull mode")
	}
	if r.URL != "" {
		if _, err := url.ParseRequestURI(r.URL); err != nil {
			return errors.New("invalid url format")
		}
	}

	if r.ScrapeTimeout != "" {
		if _, err := time.ParseDuration(r.ScrapeTimeout); err != nil {
			return errors.New("invalid scrapeTimeout format")
		}
	}

	if r.RetentionDays != nil {
		if *r.RetentionDays < 1 {
			return errors.New("retentionDays must be at least 1")
		}
		if *r.RetentionDays > 730 {
			return errors.New("retentionDays must not exceed 730 (2 years)")
		}
	}

	for pt, settings := range r.Profiles {
		profileType := valueobject.ProfileType(pt)
		if !profileType.Valid() {
			return fmt.Errorf("invalid profile type: %s", pt)
		}

		if settings.Interval != "" {
			d, err := time.ParseDuration(settings.Interval)
			if err != nil {
				return fmt.Errorf("invalid interval format for profile %s", pt)
			}
			if d < time.Second {
				return fmt.Errorf("interval for profile %s must be at least 1 second", pt)
			}
		}
		if err := validateProfileDuration(pt, settings.Duration); err != nil {
			return err
		}
		if err := validateProfileRate(pt, settings.Rate); err != nil {
			return err
		}
	}

	return nil
}

func validateProfileDuration(pt, duration string) error {
	if duration == "" {
		return nil
	}
	d, err := time.ParseDuration(duration)
	if err != nil {
		return fmt.Errorf("invalid duration format for profile %s", pt)
	}
	if pt != string(valueobject.ProfileTypeCPU) {
		return nil
	}
	if d < time.Second {
		return errors.New("CPU profile duration must be at least 1 second")
	}
	if d > 300*time.Second {
		return errors.New("CPU profile duration must not exceed 300 seconds")
	}
	return nil
}

func validateProfileRate(pt string, rate *int) error {
	if rate == nil || pt != string(valueobject.ProfileTypeCPU) {
		return nil
	}
	if *rate < 1 {
		return errors.New("CPU profile rate must be at least 1 Hz")
	}
	if *rate > 500 {
		return errors.New("CPU profile rate must not exceed 500 Hz")
	}
	return nil
}

type testTargetURLRequest struct {
	TestURLRequest
}

func (r *testTargetURLRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.TestURLRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *testTargetURLRequest) Validate() error {
	if r.URL == "" {
		return errors.New("url is required")
	}
	return nil
}

type suggestNamesRequest struct {
	Query     string
	ProjectID string
	Limit     int
}

func (r *suggestNamesRequest) Bind(req *http.Request) error {
	q := req.URL.Query()

	r.Query = q.Get("q")
	r.ProjectID = q.Get("projectId")
	r.Limit = 10

	if limitStr := q.Get("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			r.Limit = l
		}
	}

	return nil
}

func (r *suggestNamesRequest) Validate() error {
	return nil
}

type suggestLabelsRequest struct {
	Query     string
	ProjectID string
	LabelType string
	Key       string
	Limit     int
}

func (r *suggestLabelsRequest) Bind(req *http.Request) error {
	q := req.URL.Query()

	r.Query = q.Get("q")
	r.ProjectID = q.Get("projectId")
	r.LabelType = q.Get("type")
	r.Key = q.Get("key")
	r.Limit = 10

	if limitStr := q.Get("limit"); limitStr != "" {
		if l, err := strconv.Atoi(limitStr); err == nil && l > 0 {
			r.Limit = l
		}
	}

	return nil
}

func (r *suggestLabelsRequest) Validate() error {
	if r.LabelType == "value" && r.Key == "" {
		return errors.New("key parameter is required when type=value")
	}
	return nil
}

type TimeIntervalRequest struct {
	ID        string `json:"id"`
	StartTime string `json:"startTime"`
	EndTime   string `json:"endTime"`
}

type listProfilesRequest struct {
	StartTime    *time.Time
	EndTime      *time.Time
	Intervals    []in.TimeRange
	TargetID     string
	ProfileTypes []string
	Limit        int
	Offset       int
}

func (r *listProfilesRequest) Bind(req *http.Request) error {
	q := req.URL.Query()

	r.TargetID = q.Get("targetId")

	if typesStr := q.Get("types"); typesStr != "" {
		r.ProfileTypes = strings.Split(typesStr, ",")
	}

	if limitStr := q.Get("limit"); limitStr != "" {
		if limit, err := parseIntParam(limitStr, 1, 1000); err == nil {
			r.Limit = limit
		}
	}
	if offsetStr := q.Get("offset"); offsetStr != "" {
		if offset, err := parseIntParam(offsetStr, 0, 1000000); err == nil {
			r.Offset = offset
		}
	}

	if startTimeStr := q.Get("startTime"); startTimeStr != "" {
		if t, err := time.Parse(time.RFC3339, startTimeStr); err == nil {
			r.StartTime = &t
		}
	}
	if endTimeStr := q.Get("endTime"); endTimeStr != "" {
		if t, err := time.Parse(time.RFC3339, endTimeStr); err == nil {
			r.EndTime = &t
		}
	}

	if intervalsStr := q.Get("intervals"); intervalsStr != "" {
		var intervalReqs []TimeIntervalRequest
		if err := json.Unmarshal([]byte(intervalsStr), &intervalReqs); err == nil {
			for _, ir := range intervalReqs {
				start, errS := time.Parse(time.RFC3339, ir.StartTime)
				end, errE := time.Parse(time.RFC3339, ir.EndTime)
				if errS == nil && errE == nil {
					r.Intervals = append(r.Intervals, in.TimeRange{
						ID:        ir.ID,
						StartTime: start,
						EndTime:   end,
					})
				}
			}
		}
	}

	return nil
}

func (r *listProfilesRequest) Validate() error {
	return nil
}

type collectProfileHTTPRequest struct {
	CollectRequest
}

func (r *collectProfileHTTPRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.CollectRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *collectProfileHTTPRequest) Validate() error {
	if r.Duration != "" {
		if _, err := time.ParseDuration(r.Duration); err != nil {
			return errors.New("invalid duration format")
		}
	}
	profileType := valueobject.ProfileType(r.ProfileType)
	if !profileType.Valid() {
		return errors.New("invalid profile type")
	}
	return nil
}

type getFlameGraphRequest struct {
	ID         string
	SampleType string
}

func (r *getFlameGraphRequest) Bind(req *http.Request) error {
	r.ID = chi.URLParam(req, "id")
	r.SampleType = req.URL.Query().Get("sampleType")
	return nil
}

func (r *getFlameGraphRequest) Validate() error {
	if r.ID == "" {
		return errors.New("id is required")
	}
	return nil
}

type compareProfilesHTTPRequest struct {
	CompareRequest
}

func (r *compareProfilesHTTPRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.CompareRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *compareProfilesHTTPRequest) Validate() error {
	return nil
}

type getDiffFlameGraphRequest struct {
	BaseID     string
	TargetID   string
	SampleType string
}

func (r *getDiffFlameGraphRequest) Bind(req *http.Request) error {
	q := req.URL.Query()
	r.BaseID = q.Get("baseId")
	r.TargetID = q.Get("targetId")
	r.SampleType = q.Get("sampleType")
	return nil
}

func (r *getDiffFlameGraphRequest) Validate() error {
	if r.BaseID == "" || r.TargetID == "" {
		return errors.New("baseId and targetId are required")
	}
	return nil
}

type getChartDataRequest struct {
	StartTime *time.Time
	EndTime   *time.Time
	TargetID  string
	MaxPoints int
}

func (r *getChartDataRequest) Bind(req *http.Request) error {
	q := req.URL.Query()

	r.TargetID = q.Get("targetId")
	r.MaxPoints = 200

	if startTimeStr := q.Get("startTime"); startTimeStr != "" {
		if t, err := time.Parse(time.RFC3339, startTimeStr); err == nil {
			r.StartTime = &t
		}
	}
	if endTimeStr := q.Get("endTime"); endTimeStr != "" {
		if t, err := time.Parse(time.RFC3339, endTimeStr); err == nil {
			r.EndTime = &t
		}
	}
	if maxPointsStr := q.Get("maxPoints"); maxPointsStr != "" {
		if n, err := strconv.Atoi(maxPointsStr); err == nil && n > 0 {
			r.MaxPoints = n
		}
	}

	return nil
}

func (r *getChartDataRequest) Validate() error {
	if r.TargetID == "" {
		return errors.New("targetId is required")
	}
	return nil
}

type createProjectHTTPRequest struct {
	ProjectRequest
}

func (r *createProjectHTTPRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.ProjectRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *createProjectHTTPRequest) Validate() error {
	return nil
}

type updateProjectHTTPRequest struct {
	ProjectRequest
	ID string
}

func (r *updateProjectHTTPRequest) Bind(req *http.Request) error {
	r.ID = chi.URLParam(req, "id")
	if err := json.NewDecoder(req.Body).Decode(&r.ProjectRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *updateProjectHTTPRequest) Validate() error {
	if r.ID == "" {
		return errors.New("id is required")
	}
	return nil
}

type createAPIKeyHTTPRequest struct {
	APIKeyRequest
	ProjectID string
}

func (r *createAPIKeyHTTPRequest) Bind(req *http.Request) error {
	r.ProjectID = chi.URLParam(req, "id")
	if err := json.NewDecoder(req.Body).Decode(&r.APIKeyRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *createAPIKeyHTTPRequest) Validate() error {
	if r.ProjectID == "" {
		return errors.New("project id is required")
	}
	return nil
}

type updateAccountStorageLimitHTTPRequest struct {
	UpdateStorageLimitRequest
}

func (r *updateAccountStorageLimitHTTPRequest) Bind(req *http.Request) error {
	if err := json.NewDecoder(req.Body).Decode(&r.UpdateStorageLimitRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *updateAccountStorageLimitHTTPRequest) Validate() error {
	return nil
}

type updateProjectStorageLimitHTTPRequest struct {
	ProjectID string
	UpdateStorageLimitRequest
}

func (r *updateProjectStorageLimitHTTPRequest) Bind(req *http.Request) error {
	r.ProjectID = chi.URLParam(req, "id")
	if err := json.NewDecoder(req.Body).Decode(&r.UpdateStorageLimitRequest); err != nil {
		return errors.New("invalid request body")
	}
	return nil
}

func (r *updateProjectStorageLimitHTTPRequest) Validate() error {
	if r.ProjectID == "" {
		return errors.New("project id is required")
	}
	return nil
}

func (r *listTargetsRequest) ToFilter() in.TargetFilter {
	return in.TargetFilter{
		Search:      r.Search,
		ProjectID:   r.ProjectID,
		Status:      r.Status,
		Enabled:     r.Enabled,
		Archived:    r.Archived,
		HasProfiles: r.HasProfiles,
		Labels:      r.Labels,
		Limit:       r.Limit,
		Offset:      r.Offset,
	}
}

func (r *createTargetRequest) ToServiceRequest() in.CreateTargetDTO {
	enabled := true
	if r.Enabled != nil {
		enabled = *r.Enabled
	}

	scrapeTimeout := 30 * time.Second
	if r.ScrapeTimeout != "" {
		scrapeTimeout, _ = time.ParseDuration(r.ScrapeTimeout)
	}

	retentionDays := 30
	if r.RetentionDays != nil {
		retentionDays = *r.RetentionDays
	}

	insecureSkipVerify := false
	if r.InsecureSkipVerify != nil {
		insecureSkipVerify = *r.InsecureSkipVerify
	}

	mode := entity.TargetModePull
	if r.Mode == "push" {
		mode = entity.TargetModePush
	}

	return in.CreateTargetDTO{
		Name:               r.Name,
		URL:                r.URL,
		ProjectID:          r.ProjectID,
		Headers:            r.Headers,
		Enabled:            enabled,
		Profiles:           parseProfileSettings(r.Profiles),
		Labels:             r.Labels,
		ScrapeTimeout:      scrapeTimeout,
		RetentionDays:      retentionDays,
		InsecureSkipVerify: insecureSkipVerify,
		Mode:               mode,
	}
}

func (r *updateTargetRequest) ToServiceRequest() in.UpdateTargetDTO {
	updateReq := in.UpdateTargetDTO{
		Headers:            r.Headers,
		Labels:             r.Labels,
		Name:               pointer.ToOrNil(r.Name),
		URL:                pointer.ToOrNil(r.URL),
		Enabled:            r.Enabled,
		RetentionDays:      r.RetentionDays,
		InsecureSkipVerify: r.InsecureSkipVerify,
	}
	if r.ScrapeTimeout != "" {
		d, _ := time.ParseDuration(r.ScrapeTimeout)
		updateReq.ScrapeTimeout = &d
	}
	if len(r.Profiles) > 0 {
		updateReq.Profiles = parseProfileSettings(r.Profiles)
	}

	return updateReq
}

func (r *listProfilesRequest) ToFilter() in.ProfileFilter {
	filter := in.ProfileFilter{
		TargetID:  r.TargetID,
		StartTime: r.StartTime,
		EndTime:   r.EndTime,
		Intervals: r.Intervals,
		Limit:     r.Limit,
		Offset:    r.Offset,
	}
	for _, pt := range r.ProfileTypes {
		profileType := valueobject.ProfileType(pt)
		if profileType.Valid() {
			filter.ProfileTypes = append(filter.ProfileTypes, profileType)
		}
	}
	return filter
}

func (r *collectProfileHTTPRequest) ToServiceRequest() in.Profile {
	profileType := valueobject.ProfileType(r.ProfileType)
	var duration time.Duration
	if r.Duration != "" {
		duration, _ = time.ParseDuration(r.Duration)
	}
	return in.Profile{
		TargetID:    r.TargetID,
		ProfileType: profileType,
		Duration:    duration,
	}
}

func (r *createProjectHTTPRequest) ToServiceRequest() in.CreateProject {
	return in.CreateProject{
		Name: r.Name,
		Slug: r.Slug,
	}
}

func (r *updateProjectHTTPRequest) ToServiceRequest() in.UpdateProject {
	return in.UpdateProject{
		Name: r.Name,
		Slug: r.Slug,
	}
}

func (r *createAPIKeyHTTPRequest) ToServiceRequest() in.CreateTokenDTO {
	return in.CreateTokenDTO{
		ProjectID: r.ProjectID,
		Name:      r.Name,
	}
}

func parseProfileSettings(profiles map[string]ProfileSettingsRequest) map[string]entity.ProfileSettings {
	if len(profiles) == 0 {
		return nil
	}
	result := make(map[string]entity.ProfileSettings, len(profiles))
	for pt, ps := range profiles {
		settings := entity.ProfileSettings{}
		if ps.Enabled != nil {
			settings.Enabled = *ps.Enabled
		}
		if ps.Interval != "" {
			if d, err := time.ParseDuration(ps.Interval); err == nil && d > 0 {
				settings.IntervalNs = int64(d)
			}
		}
		if ps.Duration != "" {
			if d, err := time.ParseDuration(ps.Duration); err == nil && d > 0 {
				settings.DurationNs = int64(d)
			}
		}
		if ps.Rate != nil {
			settings.Rate = *ps.Rate
		}
		if ps.Debug > 0 {
			settings.Debug = ps.Debug
		}
		if ps.ForceGCBeforeHeap != nil {
			settings.ForceGCBeforeHeap = *ps.ForceGCBeforeHeap
		}
		if ps.Delta != nil {
			settings.Delta = *ps.Delta
		}
		result[pt] = settings
	}
	return result
}

type UpdateStorageLimitRequest struct {
	LimitBytes int64 `json:"limitBytes"`
}
