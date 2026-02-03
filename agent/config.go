package agent

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"runtime"
	"sort"
	"time"

	pb "github.com/sorohimm/profer/api/ingestpb"
)

// ProfileType identifies the type of pprof profile to collect.
type ProfileType string

const (
	// ProfileTypeCPU samples CPU usage over a duration.
	// Shows which functions consume the most CPU time.
	ProfileTypeCPU ProfileType = "cpu"

	// ProfileTypeHeap shows current memory allocations.
	// Useful for finding memory leaks and high memory usage.
	ProfileTypeHeap ProfileType = "heap"

	// ProfileTypeGoroutine captures stack traces of all goroutines.
	// Useful for detecting goroutine leaks.
	ProfileTypeGoroutine ProfileType = "goroutine"

	// ProfileTypeAllocs shows all allocations since program start.
	// Unlike heap, includes freed memory.
	ProfileTypeAllocs ProfileType = "allocs"

	// ProfileTypeBlock shows where goroutines block waiting.
	// Requires runtime.SetBlockProfileRate > 0.
	ProfileTypeBlock ProfileType = "block"

	// ProfileTypeMutex shows mutex contention.
	// Requires runtime.SetMutexProfileFraction > 0.
	ProfileTypeMutex ProfileType = "mutex"

	// ProfileTypeThreadCreate shows stack traces that created OS threads.
	ProfileTypeThreadCreate ProfileType = "threadcreate"

	// ProfileTypeTrace captures execution trace for detailed analysis.
	// View with: go tool trace <file>
	ProfileTypeTrace ProfileType = "trace"
)

// ProfileSettings contains configuration for a specific profile type.
type ProfileSettings struct {
	// Interval is how often to collect this profile type.
	Interval time.Duration

	// Duration is how long to run the profiler (for CPU and Trace).
	Duration time.Duration

	// Rate controls sampling rate. Meaning depends on profile type:
	//   - CPU: samples per second (Hz), typically 100
	//   - Heap/Allocs: one sample per N bytes allocated
	//   - Block: report events > N nanoseconds
	//   - Mutex: sample 1/N of events
	Rate int

	// Debug controls output format for goroutine profiles:
	//   0 = binary pprof format
	//   1 = text format
	//   2 = text format with labels
	Debug int

	// ForceGCBeforeHeap runs GC before heap profile for accurate in-use memory.
	ForceGCBeforeHeap bool
}

// Config is the complete agent configuration.
// Use the Builder API (Configure()) for easier construction.
type Config struct {
	// Push configures push mode (agent sends to server).
	// Set this OR Pull, not both.
	Push *PushConfig

	// Pull configures pull mode (server fetches from agent).
	// Set this OR Push, not both.
	Pull *PullConfig

	// HTTP configures the pprof-compatible HTTP server.
	// Can be used standalone or alongside Push/Pull.
	HTTP *HTTPConfig

	// Base contains settings common to both modes.
	Base BaseConfig
}

// BaseConfig contains settings common to both push and pull modes.
type BaseConfig struct {
	// Labels are key-value pairs attached to all profiles.
	// Used for filtering in the UI. Example: {"env": "prod", "region": "us-east-1"}
	Labels map[string]string

	// Profiles defines which profile types to collect and their settings.
	Profiles map[ProfileType]ProfileSettings

	// OnError is called when profile collection or sending fails.
	OnError func(err error)

	// ServiceName identifies this application in the Profer UI.
	ServiceName string

	// Enabled controls whether profiling is active.
	// Set to false to disable without removing agent code.
	Enabled bool
}

// PushConfig configures push mode where the agent sends profiles to the server.
type PushConfig struct {
	// ServerURL is the Profer server gRPC endpoint (e.g., "profer.example.com:9090").
	ServerURL string

	// Token is the API key for authentication.
	Token string

	// MaxRetries is how many times to retry failed sends. Default: 3.
	MaxRetries int

	// RetryDelay is the initial delay between retries. Default: 1s.
	RetryDelay time.Duration

	// UseStream enables gRPC streaming for profile uploads. Default: true.
	// Disable for environments where streaming is problematic.
	UseStream bool

	// Heartbeat configures periodic heartbeat messages.
	Heartbeat HeartbeatConfig
}

// PullConfig configures pull mode where the server fetches profiles from the agent.
type PullConfig struct {
	// Token is a shared secret for authenticating server requests.
	Token string

	// Port is the local port for the gRPC server. Default: 6060.
	Port int
}

// HeartbeatConfig controls periodic heartbeat messages to the server.
// Heartbeats keep the connection alive and report agent status.
type HeartbeatConfig struct {
	// Enabled controls whether heartbeats are sent. Default: true.
	Enabled bool

	// Interval is how often to send heartbeats. Default: 30s.
	Interval time.Duration
}

// HTTPConfig configures the pprof-compatible HTTP server.
// This allows using standard tools like: go tool pprof http://localhost:6060/debug/pprof/heap
type HTTPConfig struct {
	// Port is the HTTP server port. Default: 6060.
	Port int

	// Token is optional authentication token.
	// If empty, no authentication is required.
	Token string
}

// DefaultProfiles returns a sensible default profile configuration:
// CPU, Heap, and Goroutine profiles with 60-second intervals.
func DefaultProfiles() map[ProfileType]ProfileSettings {
	return map[ProfileType]ProfileSettings{
		ProfileTypeCPU: {
			Interval: DefaultProfileInterval,
			Duration: DefaultCPUProfileDuration,
			Rate:     DefaultCPUProfileRate,
		},
		ProfileTypeHeap: {
			Interval:          DefaultProfileInterval,
			Rate:              DefaultMemProfileRate,
			ForceGCBeforeHeap: true,
		},
		ProfileTypeGoroutine: {
			Interval: DefaultProfileInterval,
		},
	}
}

func DefaultPushConfig() *Config {
	return &Config{
		Base: BaseConfig{
			Profiles: DefaultProfiles(),
			Labels:   make(map[string]string),
			Enabled:  true,
		},
		Push: &PushConfig{
			MaxRetries: DefaultMaxRetries,
			RetryDelay: DefaultRetryDelay,
			UseStream:  true,
			Heartbeat: HeartbeatConfig{
				Enabled:  true,
				Interval: DefaultHeartbeatInterval,
			},
		},
	}
}

func DefaultPullConfig() *Config {
	return &Config{
		Base: BaseConfig{
			Profiles: DefaultProfiles(),
			Labels:   make(map[string]string),
			Enabled:  true,
		},
		Pull: &PullConfig{
			Port: DefaultPullPort,
		},
	}
}

func (c *Config) Validate() error {
	if c.Base.ServiceName == "" {
		return ErrServiceNameRequired
	}

	if len(c.Base.Profiles) == 0 {
		return ErrNoProfilesConfigured
	}

	for pt, settings := range c.Base.Profiles {
		interval := settings.Interval
		if interval == 0 {
			interval = DefaultProfileInterval
		}

		if interval < MinProfileInterval {
			return ErrInvalidProfileInterval
		}

		if pt == ProfileTypeCPU {
			duration := settings.Duration
			if duration == 0 {
				duration = DefaultCPUProfileDuration
			}
			if duration < MinCPUProfileDuration {
				return ErrInvalidCPUDuration
			}
			if duration >= interval {
				return ErrCPUDurationExceedsInterval
			}
			if settings.Rate != 0 && (settings.Rate < 1 || settings.Rate > 1000) {
				return ErrInvalidCPUProfileRate
			}
		}

		if pt == ProfileTypeTrace {
			duration := settings.Duration
			if duration == 0 {
				duration = DefaultTraceProfileDuration
			}
			if duration < time.Second {
				return fmt.Errorf("agent: trace profile duration must be at least 1 second")
			}
			if duration >= interval {
				return fmt.Errorf("agent: trace profile duration must be less than interval")
			}
		}
	}

	if c.Push != nil && c.Pull != nil {
		return ErrBothModesConfigured
	}

	if c.Push != nil {
		if c.Push.ServerURL == "" {
			return ErrServerURLRequired
		}
	}

	if c.Pull != nil {
		if c.Pull.Token == "" {
			return ErrTokenRequired
		}
		if c.Pull.Port <= 0 || c.Pull.Port > 65535 {
			return ErrInvalidPort
		}
	}

	if c.HTTP != nil {
		if c.HTTP.Port <= 0 || c.HTTP.Port > 65535 {
			return ErrInvalidPort
		}
	}

	// At least one mode must be configured: Push, Pull, or HTTP
	if c.Push == nil && c.Pull == nil && c.HTTP == nil {
		return ErrNoModeConfigured
	}

	return nil
}

func (c *Config) WithDefaults() *Config {
	if len(c.Base.Profiles) == 0 {
		c.Base.Profiles = DefaultProfiles()
	}
	if c.Base.Labels == nil {
		c.Base.Labels = make(map[string]string)
	}

	for pt, ps := range c.Base.Profiles {
		if ps.Interval < time.Second {
			ps.Interval = DefaultProfileInterval
		}

		if ps.Rate == 0 {
			switch pt {
			case ProfileTypeCPU:
				ps.Rate = DefaultCPUProfileRate
			case ProfileTypeBlock:
				ps.Rate = DefaultBlockProfileRate
			case ProfileTypeMutex:
				ps.Rate = DefaultMutexProfileFraction
			case ProfileTypeHeap, ProfileTypeAllocs:
				ps.Rate = DefaultMemProfileRate
			}
		}

		if pt == ProfileTypeCPU && ps.Duration == 0 {
			ps.Duration = DefaultCPUProfileDuration
		}
		if pt == ProfileTypeTrace && ps.Duration == 0 {
			ps.Duration = DefaultTraceProfileDuration
		}

		c.Base.Profiles[pt] = ps
	}

	if c.Base.Labels["go_version"] == "" {
		c.Base.Labels["go_version"] = runtime.Version()
	}
	if c.Base.Labels["go_os"] == "" {
		c.Base.Labels["go_os"] = runtime.GOOS
	}
	if c.Base.Labels["go_arch"] == "" {
		c.Base.Labels["go_arch"] = runtime.GOARCH
	}

	if c.Push != nil {
		if c.Push.MaxRetries == 0 {
			c.Push.MaxRetries = DefaultMaxRetries
		}
		if c.Push.RetryDelay == 0 {
			c.Push.RetryDelay = DefaultRetryDelay
		}
		if c.Push.Heartbeat.Interval == 0 {
			c.Push.Heartbeat.Interval = DefaultHeartbeatInterval
		}
	}

	if c.Pull != nil {
		if c.Pull.Port == 0 {
			c.Pull.Port = DefaultPullPort
		}
	}

	if c.HTTP != nil {
		if c.HTTP.Port == 0 {
			c.HTTP.Port = DefaultPullPort
		}
	}

	return c
}

func (c *Config) IsPushEnabled() bool {
	return c.Push != nil && c.Base.Enabled
}

func (c *Config) IsPullEnabled() bool {
	return c.Pull != nil
}

func (c *Config) GetProfileInterval(pt ProfileType) time.Duration {
	if settings, ok := c.Base.Profiles[pt]; ok && settings.Interval > 0 {
		return settings.Interval
	}
	return DefaultProfileInterval
}

func (c *Config) GetProfileDuration(pt ProfileType) time.Duration {
	if settings, ok := c.Base.Profiles[pt]; ok && settings.Duration > 0 {
		return settings.Duration
	}
	return getDefaultDuration(pt)
}

func (c *Config) ProfileTypes() []ProfileType {
	types := make([]ProfileType, 0, len(c.Base.Profiles))
	for pt := range c.Base.Profiles {
		types = append(types, pt)
	}
	return types
}

func (c *Config) applyRemoteConfig(resp *pb.ProvisioningResponse) []ProfileType {
	return c.applyRemoteConfigWithForce(resp, false)
}

func (c *Config) applyRemoteConfigForced(resp *pb.ProvisioningResponse) {
	c.applyRemoteConfigWithForce(resp, true)
}

func (c *Config) applyRemoteConfigWithForce(
	resp *pb.ProvisioningResponse,
	force bool,
) []ProfileType {
	if resp == nil {
		return nil
	}

	var overridden []ProfileType

	if force {
		for pt := range c.Base.Profiles {
			if _, inServer := resp.Profiles[string(pt)]; !inServer {
				delete(c.Base.Profiles, pt)
			}
		}
	}

	for ptStr, remote := range resp.Profiles {
		if remote == nil {
			continue
		}

		pt := ProfileType(ptStr)
		local, exists := c.Base.Profiles[pt]

		newSettings := ProfileSettings{
			Interval:          time.Duration(remote.IntervalNs),
			Duration:          time.Duration(remote.DurationNs),
			Rate:              int(remote.Rate),
			Debug:             int(remote.Debug),
			ForceGCBeforeHeap: remote.ForceGcBeforeHeap,
		}

		if !exists {
			c.Base.Profiles[pt] = newSettings
			continue
		}

		if force {
			c.Base.Profiles[pt] = newSettings
			continue
		}

		if local.Interval > 0 || local.Duration > 0 || local.Debug > 0 || local.Rate > 0 {
			overridden = append(overridden, pt)
			continue
		}

		c.Base.Profiles[pt] = newSettings
	}

	if !resp.Enabled {
		c.Base.Enabled = false
	} else if !c.Base.Enabled {
		c.Base.Enabled = true
	}

	return overridden
}

func (c *Config) Hash() string {
	h := sha256.New()

	pts := make([]string, 0, len(c.Base.Profiles))
	for pt := range c.Base.Profiles {
		pts = append(pts, string(pt))
	}
	sort.Strings(pts)

	for _, pt := range pts {
		s := c.Base.Profiles[ProfileType(pt)]
		_, _ = fmt.Fprintf(h, "%s:%d:%d:%d:%d:%v;", pt, s.Interval, s.Duration, s.Rate, s.Debug, s.ForceGCBeforeHeap)
	}

	return hex.EncodeToString(h.Sum(nil))
}
