package entity

import (
	"time"

	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type ProfileSettings struct {
	IntervalNs        int64 `json:"interval_ns,omitempty"`
	DurationNs        int64 `json:"duration_ns,omitempty"`
	Rate              int   `json:"rate,omitempty"`
	Debug             int   `json:"debug,omitempty"`
	Enabled           bool  `json:"enabled"`
	ForceGCBeforeHeap bool  `json:"force_gc_before_heap,omitempty"`
	Delta             bool  `json:"delta,omitempty"`
}

type TargetMode string

const (
	TargetModePull TargetMode = "pull"
	TargetModePush TargetMode = "push"
)

type TargetConfig struct {
	Profiles           map[string]ProfileSettings `json:"profiles"`
	LastCodeConfig     *SDKConfigState            `json:"last_code_config,omitempty"`
	Headers            map[string]string          `json:"headers,omitempty"`
	Mode               TargetMode                 `json:"mode"`
	URL                string                     `json:"url,omitempty"`
	ConfigHash         string                     `json:"config_hash,omitempty"`
	ScrapeTimeoutNs    int64                      `json:"scrape_timeout_ns"`
	RetentionDays      int                        `json:"retention_days"`
	Enabled            bool                       `json:"enabled"`
	InsecureSkipVerify bool                       `json:"insecure_skip_verify"`
	IsManualOverride   bool                       `json:"is_manual_override"`
}

type SDKConfigState struct {
	ReceivedAt time.Time                  `json:"received_at"`
	Profiles   map[string]ProfileSettings `json:"profiles,omitempty"`
}

const (
	DefaultProfileInterval = 60 * time.Second
	DefaultCPUDuration     = 10 * time.Second
	DefaultTraceDuration   = 5 * time.Second
)

const (
	DefaultCPUProfileRate       = 100
	DefaultBlockProfileRate     = 1
	DefaultMutexProfileFraction = 1
	DefaultMemProfileRate       = 524288
)

func DefaultTargetConfig() TargetConfig {
	return TargetConfig{
		Headers:       make(map[string]string),
		Enabled:       true,
		Mode:          TargetModePull,
		RetentionDays: 30,
		Profiles: map[string]ProfileSettings{
			string(valueobject.ProfileTypeCPU): {
				Enabled:    false,
				IntervalNs: int64(DefaultProfileInterval),
				DurationNs: int64(DefaultCPUDuration),
				Rate:       DefaultCPUProfileRate,
			},
			string(valueobject.ProfileTypeHeap): {
				Enabled:           true,
				IntervalNs:        int64(DefaultProfileInterval),
				Rate:              DefaultMemProfileRate,
				ForceGCBeforeHeap: true,
			},
			string(valueobject.ProfileTypeGoroutine): {
				Enabled:    true,
				IntervalNs: int64(DefaultProfileInterval),
			},
			string(valueobject.ProfileTypeAllocs): {
				Enabled:    false,
				IntervalNs: int64(DefaultProfileInterval),
				Rate:       DefaultMemProfileRate,
			},
			string(valueobject.ProfileTypeBlock): {
				Enabled:    false,
				IntervalNs: int64(DefaultProfileInterval),
				Rate:       DefaultBlockProfileRate,
			},
			string(valueobject.ProfileTypeMutex): {
				Enabled:    false,
				IntervalNs: int64(DefaultProfileInterval),
				Rate:       DefaultMutexProfileFraction,
			},
			string(valueobject.ProfileTypeTrace): {
				Enabled:    false,
				IntervalNs: int64(DefaultProfileInterval),
				DurationNs: int64(DefaultTraceDuration),
			},
		},
		ScrapeTimeoutNs: int64(30 * time.Second),
	}
}

type TargetStatus struct {
	TargetID     string     `json:"target_id"`
	LockedUntil  *time.Time `json:"locked_until"`
	LockedBy     string     `json:"locked_by"`
	NextScrapeAt time.Time  `json:"next_scrape_at"`
	LastScrapeAt *time.Time `json:"last_scrape_at"`
	LastSeenAt   *time.Time `json:"last_seen_at"`
	LastError    string     `json:"last_error"`
}

type Target struct {
	CreatedAt  time.Time
	UpdatedAt  time.Time
	ArchivedAt *time.Time
	Labels     map[string]string
	Status     *TargetStatus
	ProjectID  string
	ID         string
	Name       string
	Config     TargetConfig
}

func NewTarget(name, url, projectID string) *Target {
	now := time.Now()
	cfg := DefaultTargetConfig()
	cfg.URL = url
	return &Target{
		ID:        valueobject.NewID(),
		Name:      name,
		ProjectID: projectID,
		CreatedAt: now,
		UpdatedAt: now,
		Labels:    make(map[string]string),
		Config:    cfg,
		Status: &TargetStatus{
			NextScrapeAt: now,
		},
	}
}

func (t *Target) Interval() time.Duration {
	minInterval := DefaultProfileInterval
	for _, ps := range t.Config.Profiles {
		if ps.Enabled && ps.IntervalNs > 0 {
			interval := time.Duration(ps.IntervalNs)
			if interval < minInterval {
				minInterval = interval
			}
		}
	}
	return minInterval
}

func (t *Target) GetProfileDuration(profileType valueobject.ProfileType) time.Duration {
	if ps, ok := t.Config.Profiles[string(profileType)]; ok && ps.DurationNs > 0 {
		return time.Duration(ps.DurationNs)
	}
	return 0
}

func (t *Target) EnabledProfileTypes() []valueobject.ProfileType {
	var types []valueobject.ProfileType
	for pt, ps := range t.Config.Profiles {
		if ps.Enabled {
			types = append(types, valueobject.ProfileType(pt))
		}
	}
	return types
}

func (t *Target) GetProfileRate(profileType valueobject.ProfileType) int {
	if ps, ok := t.Config.Profiles[string(profileType)]; ok {
		return ps.Rate
	}
	return 0
}

func (t *Target) Validate() error {
	if t.Name == "" {
		return ErrInvalidTargetName
	}
	if t.Config.Mode == TargetModePull && t.Config.URL == "" {
		return ErrInvalidTargetURL
	}
	if t.Config.Mode != TargetModePull && t.Config.Mode != TargetModePush {
		return ErrInvalidTargetMode
	}
	if cpuSettings, ok := t.Config.Profiles[string(valueobject.ProfileTypeCPU)]; ok && cpuSettings.Enabled {
		if cpuSettings.DurationNs > 0 {
			cpuDuration := time.Duration(cpuSettings.DurationNs)
			if cpuDuration < time.Second || cpuDuration > 5*time.Minute {
				return ErrInvalidCPUDuration
			}
		}
		if cpuSettings.Rate > 0 && (cpuSettings.Rate < 1 || cpuSettings.Rate > 500) {
			return ErrInvalidCPURate
		}
	}
	if t.Config.ScrapeTimeoutNs < int64(time.Second) {
		return ErrInvalidScrapeTimeout
	}
	if t.Config.RetentionDays < 1 {
		return ErrInvalidRetentionDays
	}
	return nil
}
