package agent

import (
	"fmt"
	"time"
)

// Builder provides a fluent API for configuring the Profer agent.
// Use Configure() to create a new Builder, then chain method calls
// to set options, and finally call MustStart() or Start() to create
// and start the agent.
//
// Example:
//
//	agent.Configure("my-service").
//	    PushTo("localhost:9090", "token").
//	    Label("env", "production").
//	    MustStart()
type Builder struct {
	onError     func(error)
	labels      map[string]string
	profiles    map[ProfileType]ProfileSettings
	pushToken   string
	pushURL     string
	serviceName string
	pullToken   string
	errors      ValidationErrors
	heartbeat   HeartbeatConfig
	maxRetries  int
	retryDelay  time.Duration
	pullPort    int
	httpPort    int
	httpToken   string
	enabled     bool
	useStream   bool
	httpEnabled bool
}

// PullLocal creates a builder configured for local development.
// It starts an HTTP server with pprof endpoints on the specified port,
// with no authentication required.
//
// Equivalent to:
//
//	agent.Configure("local").
//	    WithHTTP(port, "").
//	    Preset(PresetDebug)
//
// Example:
//
//	// In your application
//	profiler := agent.PullLocal(6060).MustStart()
//	defer profiler.Stop()
//
//	// From terminal
//	go tool pprof http://localhost:6060/debug/pprof/heap
//	go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30
func PullLocal(port int) *Builder {
	return &Builder{
		serviceName: "local",
		labels:      make(map[string]string),
		profiles:    getPresetProfiles(PresetDebug),
		enabled:     true,
		httpEnabled: true,
		httpPort:    port,
		httpToken:   "",
	}
}

// Configure creates a new Builder with the given service name.
// The service name is required and will be used to identify this
// application in the Profer UI.
//
// Example:
//
//	agent.Configure("api-gateway").PushTo(url, token).MustStart()
func Configure(serviceName string) *Builder {
	return &Builder{
		serviceName: serviceName,
		labels:      make(map[string]string),
		profiles:    make(map[ProfileType]ProfileSettings),
		enabled:     true,
		maxRetries:  DefaultMaxRetries,
		retryDelay:  DefaultRetryDelay,
		useStream:   true,
		heartbeat: HeartbeatConfig{
			Enabled:  true,
			Interval: DefaultHeartbeatInterval,
		},
	}
}

// PushTo configures push mode where the agent actively sends profiles
// to the Profer server. This is the recommended mode for most deployments.
//
// serverURL is the gRPC endpoint (e.g., "profer.example.com:9090")
// token is the API key for authentication
func (b *Builder) PushTo(serverURL, token string) *Builder {
	b.pushURL = serverURL
	b.pushToken = token
	return b
}

// PullOn configures pull mode where the agent exposes a gRPC server
// and the Profer server fetches profiles on demand. Use this when
// agents cannot initiate outbound connections.
//
// port is the local port to listen on (e.g., 6060)
// token is a shared secret for authenticating server requests
func (b *Builder) PullOn(port int, token string) *Builder {
	b.pullPort = port
	b.pullToken = token
	return b
}

// WithHTTP enables the HTTP pprof server on the specified port.
// This provides standard /debug/pprof/* endpoints compatible with
// go tool pprof.
//
// If token is empty, no authentication is required.
//
// Example:
//
//	agent.Configure("my-service").
//	    PullOn(6060, "secret").
//	    WithHTTP(6061, "").  // HTTP on different port, no auth
//	    MustStart()
//
// Then use: go tool pprof http://localhost:6061/debug/pprof/heap
func (b *Builder) WithHTTP(port int, token string) *Builder {
	b.httpEnabled = true
	b.httpPort = port
	b.httpToken = token
	return b
}

// Label adds a single key-value label to all profiles.
// Labels are used for filtering and grouping in the UI.
// Common labels: "env", "version", "region", "cluster", "team"
func (b *Builder) Label(key, value string) *Builder {
	b.labels[key] = value
	return b
}

// Labels adds multiple labels at once from a map.
func (b *Builder) Labels(labels map[string]string) *Builder {
	for k, v := range labels {
		b.labels[k] = v
	}
	return b
}

// Preset applies a predefined set of profile configurations.
// Available presets:
//   - PresetLowOverhead: CPU and Heap only, 60s intervals
//   - PresetProduction: CPU, Heap, Goroutine, 30s intervals
//   - PresetDebug: All profile types, 10s intervals
func (b *Builder) Preset(p Preset) *Builder {
	profiles := getPresetProfiles(p)
	if profiles == nil {
		b.errors = append(b.errors, ValidationError{
			Field:   "preset",
			Value:   fmt.Sprintf("%d", p),
			Message: "unknown preset",
		})
		return b
	}
	for pt, settings := range profiles {
		b.profiles[pt] = settings
	}
	return b
}

// CPU enables CPU profiling with the given collection interval.
// Uses default duration (10s) and rate (100 Hz).
// For more control, use CPUProfile() instead.
func (b *Builder) CPU(interval time.Duration) *Builder {
	b.profiles[ProfileTypeCPU] = ProfileSettings{
		Interval: interval,
		Duration: DefaultCPUProfileDuration,
		Rate:     DefaultCPUProfileRate,
	}
	return b
}

// Heap enables heap memory profiling with the given collection interval.
// Shows memory currently in use. Forces GC before collection for accuracy.
func (b *Builder) Heap(interval time.Duration) *Builder {
	b.profiles[ProfileTypeHeap] = ProfileSettings{
		Interval:          interval,
		Rate:              DefaultMemProfileRate,
		ForceGCBeforeHeap: true,
	}
	return b
}

// Goroutine enables goroutine profiling with the given collection interval.
// Captures stack traces of all current goroutines.
func (b *Builder) Goroutine(interval time.Duration) *Builder {
	b.profiles[ProfileTypeGoroutine] = ProfileSettings{
		Interval: interval,
	}
	return b
}

// Allocs enables allocation profiling with the given collection interval.
// Shows all memory allocations since program start.
func (b *Builder) Allocs(interval time.Duration) *Builder {
	b.profiles[ProfileTypeAllocs] = ProfileSettings{
		Interval: interval,
		Rate:     DefaultMemProfileRate,
	}
	return b
}

// Block enables block profiling with the given collection interval.
// Shows where goroutines block on synchronization primitives.
// Note: Requires runtime.SetBlockProfileRate to be set.
func (b *Builder) Block(interval time.Duration) *Builder {
	b.profiles[ProfileTypeBlock] = ProfileSettings{
		Interval: interval,
		Rate:     DefaultBlockProfileRate,
	}
	return b
}

// Mutex enables mutex contention profiling with the given interval.
// Shows mutex contention - where goroutines wait for locks.
// Note: Requires runtime.SetMutexProfileFraction to be set.
func (b *Builder) Mutex(interval time.Duration) *Builder {
	b.profiles[ProfileTypeMutex] = ProfileSettings{
		Interval: interval,
		Rate:     DefaultMutexProfileFraction,
	}
	return b
}

// ThreadCreate enables thread creation profiling.
// Shows stack traces that led to creation of new OS threads.
func (b *Builder) ThreadCreate(interval time.Duration) *Builder {
	b.profiles[ProfileTypeThreadCreate] = ProfileSettings{
		Interval: interval,
	}
	return b
}

// Trace enables execution trace collection.
// Captures detailed runtime events. Use sparingly as it has higher overhead.
// View traces with: go tool trace <file>
func (b *Builder) Trace(interval time.Duration) *Builder {
	b.profiles[ProfileTypeTrace] = ProfileSettings{
		Interval: interval,
		Duration: DefaultTraceProfileDuration,
	}
	return b
}

// CPUProfile enables CPU profiling with detailed settings.
//   - Interval: how often to collect (e.g., 60s)
//   - Duration: how long each collection runs (e.g., 10s)
//   - Hz: sampling rate, 1-1000 (default 100)
func (b *Builder) CPUProfile(s CPUSettings) *Builder {
	b.profiles[ProfileTypeCPU] = ProfileSettings{
		Interval: s.Interval,
		Duration: s.Duration,
		Rate:     s.Hz,
	}
	return b
}

// HeapProfile enables heap profiling with detailed settings.
//   - Interval: how often to collect
//   - SampleBytes: one sample per N bytes allocated (default 512KB)
//   - ForceGC: run GC before collection for more accurate in-use memory
func (b *Builder) HeapProfile(s HeapSettings) *Builder {
	b.profiles[ProfileTypeHeap] = ProfileSettings{
		Interval:          s.Interval,
		Rate:              s.SampleBytes,
		ForceGCBeforeHeap: s.ForceGC,
	}
	return b
}

// GoroutineProfile enables goroutine profiling with detailed settings.
//   - Interval: how often to collect
//   - Debug: 0=binary pprof, 1=text format, 2=text with labels
func (b *Builder) GoroutineProfile(s GoroutineSettings) *Builder {
	b.profiles[ProfileTypeGoroutine] = ProfileSettings{
		Interval: s.Interval,
		Debug:    s.Debug,
	}
	return b
}

// AllocsProfile enables allocation profiling with detailed settings.
//   - Interval: how often to collect
//   - SampleBytes: one sample per N bytes allocated
func (b *Builder) AllocsProfile(s AllocsSettings) *Builder {
	b.profiles[ProfileTypeAllocs] = ProfileSettings{
		Interval: s.Interval,
		Rate:     s.SampleBytes,
	}
	return b
}

// BlockProfile enables block profiling with detailed settings.
//   - Interval: how often to collect
//   - ThresholdNs: report blocking events longer than N nanoseconds
func (b *Builder) BlockProfile(s BlockSettings) *Builder {
	b.profiles[ProfileTypeBlock] = ProfileSettings{
		Interval: s.Interval,
		Rate:     s.ThresholdNs,
	}
	return b
}

// MutexProfile enables mutex profiling with detailed settings.
//   - Interval: how often to collect
//   - Fraction: sample 1/N of mutex contention events (1 = all events)
func (b *Builder) MutexProfile(s MutexSettings) *Builder {
	b.profiles[ProfileTypeMutex] = ProfileSettings{
		Interval: s.Interval,
		Rate:     s.Fraction,
	}
	return b
}

// TraceProfile enables execution trace with detailed settings.
//   - Interval: how often to collect
//   - Duration: how long to trace (e.g., 5s)
func (b *Builder) TraceProfile(s TraceSettings) *Builder {
	b.profiles[ProfileTypeTrace] = ProfileSettings{
		Interval: s.Interval,
		Duration: s.Duration,
	}
	return b
}

// ThreadCreateProfile enables thread creation profiling with settings.
func (b *Builder) ThreadCreateProfile(s ThreadCreateSettings) *Builder {
	b.profiles[ProfileTypeThreadCreate] = ProfileSettings{
		Interval: s.Interval,
	}
	return b
}

// OnError sets a callback function that will be called when
// profile collection or sending fails. Use this for logging
// or sending errors to your error tracking system.
func (b *Builder) OnError(handler func(error)) *Builder {
	b.onError = handler
	return b
}

// Disabled turns off the agent. Useful for local development
// or when controlled by environment variables.
//
// Example:
//
//	builder := agent.Configure("svc").PushTo(url, token)
//	if os.Getenv("PROFER_DISABLED") == "true" {
//	    builder = builder.Disabled()
//	}
func (b *Builder) Disabled() *Builder {
	b.enabled = false
	return b
}

// WithRetries configures retry behavior for failed profile sends.
// Default: 3 retries with 1 second delay.
func (b *Builder) WithRetries(maxRetries int, delay time.Duration) *Builder {
	b.maxRetries = maxRetries
	b.retryDelay = delay
	return b
}

// WithHeartbeat sets the interval for heartbeat messages.
// Heartbeats keep the connection alive and report agent status.
// Default: 30 seconds.
func (b *Builder) WithHeartbeat(interval time.Duration) *Builder {
	b.heartbeat.Enabled = true
	b.heartbeat.Interval = interval
	return b
}

// WithoutHeartbeat disables heartbeat messages.
// Not recommended unless you have specific requirements.
func (b *Builder) WithoutHeartbeat() *Builder {
	b.heartbeat.Enabled = false
	return b
}

// WithoutStream disables streaming and uses unary RPCs instead.
// Use when streaming connections are problematic (some proxies).
func (b *Builder) WithoutStream() *Builder {
	b.useStream = false
	return b
}

// Build creates a Config from the builder settings.
// Returns an error if validation fails.
// Use MustBuild() if you prefer panics over error handling.
func (b *Builder) Build() (*Config, error) {
	if err := b.validate(); err != nil {
		return nil, err
	}
	return b.buildConfig(), nil
}

// MustBuild creates a Config from the builder settings.
// Panics if validation fails.
func (b *Builder) MustBuild() *Config {
	cfg, err := b.Build()
	if err != nil {
		panic(fmt.Sprintf("profer: builder validation failed: %v", err))
	}
	return cfg
}

// Start creates and starts the agent.
// Returns an error if validation or connection fails.
// Remember to call agent.Stop() on shutdown.
func (b *Builder) Start() (*Agent, error) {
	cfg, err := b.Build()
	if err != nil {
		return nil, err
	}
	agent, err := New(cfg)
	if err != nil {
		return nil, err
	}
	agent.Start()
	return agent, nil
}

// MustStart creates and starts the agent.
// Panics if validation or connection fails.
// This is the recommended way to start the agent in main().
//
// Example:
//
//	profiler := agent.Configure("my-service").
//	    PushTo("localhost:9090", "token").
//	    MustStart()
//	defer profiler.Stop()
func (b *Builder) MustStart() *Agent {
	agent, err := b.Start()
	if err != nil {
		panic(fmt.Sprintf("profer: failed to start agent: %v", err))
	}
	return agent
}

func (b *Builder) validate() error {
	var errs ValidationErrors

	errs = append(errs, b.errors...)

	if b.serviceName == "" {
		errs = append(errs, ValidationError{
			Field:   "serviceName",
			Message: "service name is required",
		})
	}

	hasPush := b.pushURL != ""
	hasPull := b.pullPort > 0 || b.pullToken != ""
	hasHTTP := b.httpEnabled

	if !hasPush && !hasPull && !hasHTTP {
		errs = append(errs, ValidationError{
			Field:   "mode",
			Message: "at least one of PushTo, PullOn, or WithHTTP must be configured",
		})
	}

	if hasPush && hasPull {
		errs = append(errs, ValidationError{
			Field:   "mode",
			Message: "cannot configure both push and pull modes",
		})
	}

	if hasPush {
		if b.pushURL == "" {
			errs = append(errs, ValidationError{
				Field:   "pushURL",
				Message: "server URL is required for push mode",
			})
		}
	}

	if hasPull {
		if b.pullToken == "" {
			errs = append(errs, ValidationError{
				Field:   "pullToken",
				Message: "token is required for pull mode",
			})
		}
		if b.pullPort <= 0 || b.pullPort > 65535 {
			errs = append(errs, ValidationError{
				Field:   "pullPort",
				Value:   fmt.Sprintf("%d", b.pullPort),
				Message: "port must be between 1 and 65535",
			})
		}
	}

	if hasHTTP {
		if b.httpPort <= 0 || b.httpPort > 65535 {
			errs = append(errs, ValidationError{
				Field:   "httpPort",
				Value:   fmt.Sprintf("%d", b.httpPort),
				Message: "port must be between 1 and 65535",
			})
		}
	}

	// Profiles are only required for push/pull modes (scheduled collection)
	// HTTP-only mode serves on-demand profiles
	if (hasPush || hasPull) && len(b.profiles) == 0 {
		errs = append(errs, ValidationError{
			Field:   "profiles",
			Message: "at least one profile type must be enabled",
		})
	}

	for pt, settings := range b.profiles {
		errs = append(errs, b.validateProfile(pt, settings)...)
	}

	if len(errs) > 0 {
		return errs
	}
	return nil
}

func (b *Builder) validateProfile(pt ProfileType, s ProfileSettings) ValidationErrors {
	var errs ValidationErrors
	prefix := string(pt)

	if s.Interval > 0 && s.Interval < MinProfileInterval {
		errs = append(errs, ValidationError{
			Field:   prefix + ".interval",
			Value:   s.Interval.String(),
			Message: fmt.Sprintf("interval must be at least %s", MinProfileInterval),
		})
	}

	switch pt {
	case ProfileTypeCPU:
		if s.Duration > 0 && s.Duration < MinCPUProfileDuration {
			errs = append(errs, ValidationError{
				Field:   prefix + ".duration",
				Value:   s.Duration.String(),
				Message: fmt.Sprintf("duration must be at least %s", MinCPUProfileDuration),
			})
		}
		if s.Duration > 0 && s.Interval > 0 && s.Duration >= s.Interval {
			errs = append(errs, ValidationError{
				Field:   prefix + ".duration",
				Value:   s.Duration.String(),
				Message: "duration must be less than interval",
			})
		}
		if s.Rate != 0 && (s.Rate < 1 || s.Rate > 1000) {
			errs = append(errs, ValidationError{
				Field:   prefix + ".hz",
				Value:   fmt.Sprintf("%d", s.Rate),
				Message: "Hz must be between 1 and 1000",
			})
		}

	case ProfileTypeTrace:
		if s.Duration > 0 && s.Duration < time.Second {
			errs = append(errs, ValidationError{
				Field:   prefix + ".duration",
				Value:   s.Duration.String(),
				Message: "trace duration must be at least 1 second",
			})
		}
		if s.Duration > 0 && s.Interval > 0 && s.Duration >= s.Interval {
			errs = append(errs, ValidationError{
				Field:   prefix + ".duration",
				Value:   s.Duration.String(),
				Message: "duration must be less than interval",
			})
		}

	case ProfileTypeGoroutine:
		if s.Debug < 0 || s.Debug > 2 {
			errs = append(errs, ValidationError{
				Field:   prefix + ".debug",
				Value:   fmt.Sprintf("%d", s.Debug),
				Message: "debug level must be 0, 1, or 2",
			})
		}
	}

	return errs
}

func (b *Builder) buildConfig() *Config {
	cfg := &Config{
		Base: BaseConfig{
			ServiceName: b.serviceName,
			Labels:      b.labels,
			Profiles:    b.profiles,
			OnError:     b.onError,
			Enabled:     b.enabled,
		},
	}

	if b.pushURL != "" {
		cfg.Push = &PushConfig{
			ServerURL:  b.pushURL,
			Token:      b.pushToken,
			MaxRetries: b.maxRetries,
			RetryDelay: b.retryDelay,
			UseStream:  b.useStream,
			Heartbeat:  b.heartbeat,
		}
	}

	if b.pullPort > 0 || b.pullToken != "" {
		port := b.pullPort
		if port == 0 {
			port = DefaultPullPort
		}
		cfg.Pull = &PullConfig{
			Port:  port,
			Token: b.pullToken,
		}
	}

	if b.httpEnabled {
		port := b.httpPort
		if port == 0 {
			port = DefaultPullPort
		}
		cfg.HTTP = &HTTPConfig{
			Port:  port,
			Token: b.httpToken,
		}
	}

	return cfg.WithDefaults()
}
