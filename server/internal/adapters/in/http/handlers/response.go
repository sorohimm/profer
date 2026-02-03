package handlers

import (
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
)

type ProfileSettingsResponse struct {
	Interval          string `json:"interval,omitempty"`
	Duration          string `json:"duration,omitempty"`
	Rate              int    `json:"rate,omitempty"`
	Debug             int    `json:"debug,omitempty"`
	Enabled           bool   `json:"enabled"`
	ForceGCBeforeHeap bool   `json:"forceGCBeforeHeap,omitempty"`
	Delta             bool   `json:"delta,omitempty"`
}

type SDKConfigStateResponse struct {
	Profiles   map[string]ProfileSettingsResponse `json:"profiles,omitempty"`
	ReceivedAt string                             `json:"receivedAt,omitempty"`
}

type TargetResponse struct {
	Headers            map[string]string                  `json:"headers"`
	Labels             map[string]string                  `json:"labels"`
	Profiles           map[string]ProfileSettingsResponse `json:"profiles"`
	LastCodeConfig     *SDKConfigStateResponse            `json:"lastCodeConfig,omitempty"`
	ProjectID          string                             `json:"projectId"`
	Mode               string                             `json:"mode"`
	Name               string                             `json:"name"`
	ID                 string                             `json:"id"`
	ScrapeTimeout      string                             `json:"scrapeTimeout"`
	UpdatedAt          string                             `json:"updatedAt"`
	ArchivedAt         string                             `json:"archivedAt,omitempty"`
	URL                string                             `json:"url"`
	ConfigSource       string                             `json:"configSource"`
	ConfigHash         string                             `json:"configHash,omitempty"`
	CreatedAt          string                             `json:"createdAt"`
	OnlineStatus       string                             `json:"onlineStatus"`
	LastSeenAt         *string                            `json:"lastSeenAt,omitempty"`
	LastError          string                             `json:"lastError,omitempty"`
	RetentionDays      int                                `json:"retentionDays"`
	Enabled            bool                               `json:"enabled"`
	InsecureSkipVerify bool                               `json:"insecureSkipVerify"`
	IsManualOverride   bool                               `json:"isManualOverride"`
}

func (r *TargetResponse) From(t *entity.Target) {
	labels := t.Labels
	if labels == nil {
		labels = make(map[string]string)
	}

	headers := t.Config.Headers
	if headers == nil {
		headers = make(map[string]string)
	}

	profiles := make(map[string]ProfileSettingsResponse, len(t.Config.Profiles))
	for pt, ps := range t.Config.Profiles {
		resp := ProfileSettingsResponse{
			Enabled:           ps.Enabled,
			Rate:              ps.Rate,
			Debug:             ps.Debug,
			ForceGCBeforeHeap: ps.ForceGCBeforeHeap,
			Delta:             ps.Delta,
		}
		if ps.IntervalNs > 0 {
			resp.Interval = time.Duration(ps.IntervalNs).String()
		}
		if ps.DurationNs > 0 {
			resp.Duration = time.Duration(ps.DurationNs).String()
		}
		profiles[pt] = resp
	}

	configSource := "code"
	if t.Config.IsManualOverride {
		configSource = "ui"
	}

	lastCodeConfig := buildLastCodeConfig(t.Config.LastCodeConfig)

	r.ID = t.ID
	r.ProjectID = t.ProjectID
	r.Name = t.Name
	r.URL = t.Config.URL
	r.Headers = headers
	r.Enabled = t.Config.Enabled
	r.Profiles = profiles
	r.CreatedAt = t.CreatedAt.Format(time.RFC3339)
	r.UpdatedAt = t.UpdatedAt.Format(time.RFC3339)
	r.Labels = labels
	r.ScrapeTimeout = time.Duration(t.Config.ScrapeTimeoutNs).String()
	r.RetentionDays = t.Config.RetentionDays
	r.InsecureSkipVerify = t.Config.InsecureSkipVerify
	r.Mode = string(t.Config.Mode)
	r.ConfigSource = configSource
	r.ConfigHash = t.Config.ConfigHash
	r.IsManualOverride = t.Config.IsManualOverride
	r.LastCodeConfig = lastCodeConfig

	if t.ArchivedAt != nil {
		r.ArchivedAt = t.ArchivedAt.Format(time.RFC3339)
	}

	if t.Status != nil {
		r.OnlineStatus = string(valueobject.CalculateOnlineStatus(t.Status.LastSeenAt))
		if t.Status.LastSeenAt != nil {
			lastSeen := t.Status.LastSeenAt.Format(time.RFC3339)
			r.LastSeenAt = &lastSeen
		}
		r.LastError = t.Status.LastError
	} else {
		r.OnlineStatus = string(valueobject.StatusUnknown)
	}
}

type TargetListResponse struct {
	Targets []TargetResponse `json:"targets"`
	Total   int              `json:"total"`
	Limit   int              `json:"limit"`
	Offset  int              `json:"offset"`
}

type ConnectionTestResponse struct {
	ResponseTime string   `json:"responseTime,omitempty"`
	Error        string   `json:"error,omitempty"`
	Profiles     []string `json:"profiles,omitempty"`
	StatusCode   int      `json:"statusCode,omitempty"`
	Success      bool     `json:"success"`
}

func (r *ConnectionTestResponse) From(result *in.ConnectionTestResult) {
	r.Success = result.Success
	r.StatusCode = result.StatusCode
	r.Error = result.Error
	r.Profiles = result.Profiles
	if result.ResponseTime > 0 {
		r.ResponseTime = result.ResponseTime.String()
	}
}

type SuggestionsResponse struct {
	Suggestions []string `json:"suggestions"`
}

type SampleValueResponse struct {
	Unit  string `json:"unit"`
	Value int64  `json:"value"`
}

type ProfileResponse struct {
	SampleValues map[string]SampleValueResponse `json:"sampleValues,omitempty"`
	Metadata     *ProfileMetadataResponse       `json:"metadata,omitempty"`
	ID           string                         `json:"id"`
	TargetID     string                         `json:"targetId"`
	Type         string                         `json:"type"`
	StoragePath  string                         `json:"storagePath"`
	Unit         string                         `json:"unit"`
	Duration     string                         `json:"duration,omitempty"`
	CollectedAt  string                         `json:"collectedAt"`
	Trend        string                         `json:"trend"`
	Size         int64                          `json:"size"`
	TotalValue   int64                          `json:"totalValue"`
	Delta        int64                          `json:"delta"`
	DeltaPercent float64                        `json:"deltaPercent"`
}

func (r *ProfileResponse) From(p *entity.Profile) {
	r.ID = p.ID
	r.TargetID = p.TargetID
	r.Type = string(p.Type)
	r.StoragePath = p.StoragePath
	r.Size = p.Size
	r.TotalValue = p.TotalValue
	r.Unit = p.Unit
	r.CollectedAt = p.CollectedAt.Format(time.RFC3339)

	if len(p.SampleValues) > 0 {
		r.SampleValues = make(map[string]SampleValueResponse)
		for k, v := range p.SampleValues {
			r.SampleValues[k] = SampleValueResponse{
				Value: v.Value,
				Unit:  v.Unit,
			}
		}
	}

	if p.Duration > 0 {
		r.Duration = p.Duration.String()
	}

	if p.Metadata.GoVersion != "" || p.Metadata.NumGoroutine > 0 {
		r.Metadata = &ProfileMetadataResponse{
			GoVersion:    p.Metadata.GoVersion,
			RuntimeOS:    p.Metadata.RuntimeOS,
			RuntimeArch:  p.Metadata.RuntimeArch,
			NumGoroutine: p.Metadata.NumGoroutine,
		}
	}
}

type ProfileMetadataResponse struct {
	GoVersion    string `json:"goVersion,omitempty"`
	RuntimeOS    string `json:"runtimeOs,omitempty"`
	RuntimeArch  string `json:"runtimeArch,omitempty"`
	NumGoroutine int    `json:"numGoroutine,omitempty"`
}

type ProfileListResponse struct {
	IntervalCounts map[string]int64  `json:"intervalCounts,omitempty"`
	Profiles       []ProfileResponse `json:"profiles"`
	Total          int64             `json:"total"`
	Limit          int               `json:"limit"`
	Offset         int               `json:"offset"`
}

type ChartDataPoint struct {
	SampleValues map[string]SampleValueResponse `json:"sampleValues"`
	ProfileID    string                         `json:"profileId"`
	Timestamp    string                         `json:"timestamp"`
	Unit         string                         `json:"unit"`
	Size         int64                          `json:"size"`
	Value        int64                          `json:"value"`
}

type ChartSeriesResponse struct {
	Type   string           `json:"type"`
	Points []ChartDataPoint `json:"points"`
}

type ChartDataResponse struct {
	TargetID string                `json:"targetId"`
	Series   []ChartSeriesResponse `json:"series"`
	Total    int64                 `json:"total"`
}

type ComparisonResponse struct {
	BaseID           string            `json:"baseId"`
	TargetID         string            `json:"targetId"`
	NewFunctions     []HotspotResponse `json:"newFunctions"`
	RemovedFunctions []HotspotResponse `json:"removedFunctions"`
	TopGrowers       []HotspotResponse `json:"topGrowers"`
	TopShrinkers     []HotspotResponse `json:"topShrinkers"`
	Summary          ComparisonSummary `json:"summary"`
}

func (r *ComparisonResponse) From(c *entity.ProfileComparison) {
	r.FromWithThreshold(c, 0)
}

func (r *ComparisonResponse) FromWithThreshold(c *entity.ProfileComparison, threshold int64) {
	r.BaseID = c.BaseProfile.ID
	r.TargetID = c.TargetProfile.ID
	r.Summary = ComparisonSummary{
		TotalBase:    c.Summary.TotalBase,
		TotalTarget:  c.Summary.TotalTarget,
		TotalDelta:   c.Summary.TotalDelta,
		DeltaPercent: c.Summary.DeltaPercent,
	}

	r.NewFunctions = []HotspotResponse{}
	r.RemovedFunctions = []HotspotResponse{}
	r.TopGrowers = []HotspotResponse{}
	r.TopShrinkers = []HotspotResponse{}

	passesThreshold := func(hs *entity.Hotspot) bool {
		if threshold <= 0 {
			return true
		}
		delta := hs.SelfDelta
		if delta < 0 {
			delta = -delta
		}
		return delta >= threshold
	}

	for i := range c.Summary.NewFunctions {
		if passesThreshold(&c.Summary.NewFunctions[i]) {
			var hr HotspotResponse
			hr.From(&c.Summary.NewFunctions[i])
			r.NewFunctions = append(r.NewFunctions, hr)
		}
	}

	for i := range c.Summary.RemovedFunctions {
		if passesThreshold(&c.Summary.RemovedFunctions[i]) {
			var hr HotspotResponse
			hr.From(&c.Summary.RemovedFunctions[i])
			r.RemovedFunctions = append(r.RemovedFunctions, hr)
		}
	}

	for i := range c.Summary.TopGrowers {
		if passesThreshold(&c.Summary.TopGrowers[i]) {
			var hr HotspotResponse
			hr.From(&c.Summary.TopGrowers[i])
			r.TopGrowers = append(r.TopGrowers, hr)
		}
	}

	for i := range c.Summary.TopShrinkers {
		if passesThreshold(&c.Summary.TopShrinkers[i]) {
			var hr HotspotResponse
			hr.From(&c.Summary.TopShrinkers[i])
			r.TopShrinkers = append(r.TopShrinkers, hr)
		}
	}
}

type ComparisonSummary struct {
	TotalBase    int64   `json:"totalBase"`
	TotalTarget  int64   `json:"totalTarget"`
	TotalDelta   int64   `json:"totalDelta"`
	DeltaPercent float64 `json:"deltaPercent"`
}

type HotspotResponse struct {
	SelfDeltaPercent *float64 `json:"selfDeltaPercent,omitempty"`
	CumDeltaPercent  *float64 `json:"cumDeltaPercent,omitempty"`
	FunctionName     string   `json:"functionName"`
	File             string   `json:"file"`
	Package          string   `json:"package"`
	DeltaType        string   `json:"deltaType"`
	Line             int      `json:"line"`
	BaseSelf         int64    `json:"baseSelf"`
	TargetSelf       int64    `json:"targetSelf"`
	SelfDelta        int64    `json:"selfDelta"`
	BaseCum          int64    `json:"baseCum"`
	TargetCum        int64    `json:"targetCum"`
	CumDelta         int64    `json:"cumDelta"`
}

func (r *HotspotResponse) From(hs *entity.Hotspot) {
	r.FunctionName = hs.FunctionName
	r.File = hs.File
	r.Line = hs.Line
	r.Package = hs.Package
	r.DeltaType = hs.DeltaType
	r.BaseSelf = hs.BaseSelf
	r.TargetSelf = hs.TargetSelf
	r.SelfDelta = hs.SelfDelta
	r.BaseCum = hs.BaseCum
	r.TargetCum = hs.TargetCum
	r.CumDelta = hs.CumDelta
	r.SelfDeltaPercent = hs.SelfDeltaPercent
	r.CumDeltaPercent = hs.CumDeltaPercent
}

type ProjectResponse struct {
	ID                string `json:"id"`
	Name              string `json:"name"`
	Slug              string `json:"slug"`
	CreatedAt         string `json:"createdAt"`
	UpdatedAt         string `json:"updatedAt"`
	StorageUsedBytes  int64  `json:"storageUsedBytes"`
	StorageLimitBytes int64  `json:"storageLimitBytes"`
}

func (r *ProjectResponse) From(p *entity.Project) {
	r.ID = p.ID
	r.Name = p.Name
	r.Slug = p.Slug
	r.StorageUsedBytes = p.StorageUsedBytes
	r.StorageLimitBytes = p.StorageLimitBytes
	r.CreatedAt = p.CreatedAt.Format(time.RFC3339)
	r.UpdatedAt = p.UpdatedAt.Format(time.RFC3339)
}

type ProjectListResponse struct {
	Projects []ProjectResponse `json:"projects"`
}

type APIKeyResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	PlainKey  string `json:"plainKey,omitempty"`
	KeyPrefix string `json:"keyPrefix"`
}

func (r *APIKeyResponse) From(result *in.CreateTokenResult) {
	r.ID = result.ID
	r.Name = result.Name
	r.PlainKey = result.PlainKey
	r.KeyPrefix = result.KeyPrefix
}

type APIKeyInfoResponse struct {
	ID         string  `json:"id"`
	ProjectID  string  `json:"projectId"`
	Name       string  `json:"name"`
	KeyPrefix  string  `json:"keyPrefix"`
	LastUsedAt *string `json:"lastUsedAt,omitempty"`
	CreatedAt  string  `json:"createdAt"`
	IsRevoked  bool    `json:"isRevoked"`
}

func (r *APIKeyInfoResponse) From(k *in.TokenData) {
	r.ID = k.ID
	r.ProjectID = k.ProjectID
	r.Name = k.Name
	r.KeyPrefix = k.KeyPrefix
	r.LastUsedAt = k.LastUsedAt
	r.CreatedAt = k.CreatedAt
	r.IsRevoked = k.IsRevoked
}

type APIKeyListResponse struct {
	APIKeys []APIKeyInfoResponse `json:"apiKeys"`
}

type StorageInfoResponse struct {
	TopProjects []ProjectStorageResponse `json:"topProjects"`
	Account     AccountStorageResponse   `json:"account"`
}

func (r *StorageInfoResponse) From(info *in.StorageData) {
	r.Account = AccountStorageResponse{
		TotalStorageLimitBytes: info.Account.TotalStorageLimitBytes,
		TotalStorageUsedBytes:  info.Account.TotalStorageUsedBytes,
		UsagePercent:           info.Account.StorageUsagePercent(),
	}

	r.TopProjects = make([]ProjectStorageResponse, len(info.TopProjects))
	for i, p := range info.TopProjects {
		r.TopProjects[i].From(p)
	}
}

type AccountStorageResponse struct {
	TotalStorageLimitBytes int64   `json:"totalStorageLimitBytes"`
	TotalStorageUsedBytes  int64   `json:"totalStorageUsedBytes"`
	UsagePercent           float64 `json:"usagePercent"`
}

type ProjectStorageResponse struct {
	ID                string `json:"id"`
	Name              string `json:"name"`
	Slug              string `json:"slug"`
	StorageUsedBytes  int64  `json:"storageUsedBytes"`
	StorageLimitBytes int64  `json:"storageLimitBytes"`
}

func (r *ProjectStorageResponse) From(p *entity.Project) {
	r.ID = p.ID
	r.Name = p.Name
	r.Slug = p.Slug
	r.StorageUsedBytes = p.StorageUsedBytes
	r.StorageLimitBytes = p.StorageLimitBytes
}

func buildLastCodeConfig(lcc *entity.SDKConfigState) *SDKConfigStateResponse {
	if lcc == nil {
		return nil
	}

	result := &SDKConfigStateResponse{}
	if !lcc.ReceivedAt.IsZero() {
		result.ReceivedAt = lcc.ReceivedAt.Format(time.RFC3339)
	}

	if len(lcc.Profiles) == 0 {
		return result
	}

	result.Profiles = make(map[string]ProfileSettingsResponse, len(lcc.Profiles))
	for pt, ps := range lcc.Profiles {
		resp := ProfileSettingsResponse{
			Enabled:           ps.Enabled,
			Rate:              ps.Rate,
			Debug:             ps.Debug,
			ForceGCBeforeHeap: ps.ForceGCBeforeHeap,
			Delta:             ps.Delta,
		}
		if ps.IntervalNs > 0 {
			resp.Interval = time.Duration(ps.IntervalNs).String()
		}
		if ps.DurationNs > 0 {
			resp.Duration = time.Duration(ps.DurationNs).String()
		}
		result.Profiles[pt] = resp
	}

	return result
}
