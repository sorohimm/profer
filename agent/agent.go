package agent

import (
	"context"
	"errors"
	"fmt"
	pb "github.com/sorohimm/profer/api/ingestpb"
	"log"
	"sync"
	"sync/atomic"
	"time"
)

// Agent collects and sends pprof profiles to a Profer server.
// Create with Configure().MustStart() or New() + Start().
//
// The agent runs background goroutines that:
//   - Collect profiles at configured intervals
//   - Send profiles to the server (push mode) or serve them (pull mode)
//   - Send periodic heartbeats
//   - Receive dynamic configuration updates from the server
//
// Always call Stop() to cleanly shut down the agent.
type Agent struct {
	serverEnabledProfiles atomic.Value
	collector             ProfileCollector
	sender                ProfileSender
	ctx                   context.Context
	registrationDone      chan struct{}
	config                *Config
	server                *server
	httpServer            *HTTPServer
	cancel                context.CancelFunc
	rescheduleChs         map[ProfileType]chan ProfileSettings
	localOverrides        map[ProfileType]bool
	wg                    sync.WaitGroup
	mu                    sync.Mutex
	rescheduleMu          sync.RWMutex
	serverConfigReceived  atomic.Bool
	running               atomic.Bool
	paused                atomic.Bool
}

// New creates an Agent with the given configuration.
// Call Start() to begin profiling, and Stop() to shut down.
//
// For simpler usage, use Configure().MustStart() instead.
//
// Returns an error if configuration is invalid or connection fails.
func New(cfg *Config) (*Agent, error) {
	if cfg == nil {
		cfg = DefaultPushConfig()
	}

	cfg = cfg.WithDefaults()

	if err := cfg.Validate(); err != nil {
		return nil, err
	}

	c := newCollector(&cfg.Base)

	agent := &Agent{
		config:    cfg,
		collector: c,
	}

	if cfg.IsPushEnabled() {
		s := newSender(cfg)
		if err := s.connect(context.Background(), cfg.Push.ServerURL); err != nil {
			return nil, fmt.Errorf("connect to endpoint: %w", err)
		}
		agent.sender = s
	}

	return agent, nil
}

// Start begins profile collection in background goroutines.
// Safe to call multiple times (subsequent calls are no-ops).
// Call Stop() to shut down the agent.
func (a *Agent) Start() {
	a.mu.Lock()

	if a.running.Load() {
		a.mu.Unlock()
		return
	}

	if !a.config.Base.Enabled {
		a.mu.Unlock()
		return
	}

	a.ctx, a.cancel = context.WithCancel(context.Background())
	a.running.Store(true)

	if a.config.IsPushEnabled() && a.sender != nil {
		if err := a.performHandshake(); err != nil {
			if errors.Is(err, ErrUnauthorized) {
				log.Printf("\n" +
					"[Profer] ========================================\n" +
					"[Profer] AUTHENTICATION FAILED\n" +
					"[Profer] ========================================\n" +
					"[Profer] The provided API token is invalid or missing.\n" +
					"[Profer] Please check your configuration:\n" +
					"[Profer]   - Verify the token is correct\n" +
					"[Profer]   - Ensure the token has not expired\n" +
					"[Profer]   - Check that the token has proper permissions\n" +
					"[Profer] ========================================\n" +
					"[Profer] Agent will NOT start. No profiles will be collected.\n" +
					"[Profer] ========================================\n")
			} else {
				log.Printf("[Profer] Handshake failed: %v. Agent will not start.", err)
			}
			a.running.Store(false)
			if a.cancel != nil {
				a.cancel()
			}
			a.mu.Unlock()
			return
		}
		log.Printf("[Profer] Handshake successful, starting agent...")
	}

	if c, ok := a.collector.(*collector); ok {
		a.wg.Add(1)
		go func() {
			defer a.wg.Done()
			c.RunMemStatsRefresher(a.ctx)
		}()
	}

	if a.config.IsPushEnabled() {
		a.localOverrides = make(map[ProfileType]bool)
		for pt, settings := range a.config.Base.Profiles {
			if settings.Interval > 0 || settings.Duration > 0 {
				a.localOverrides[pt] = true
			}
		}

		a.rescheduleChs = make(map[ProfileType]chan ProfileSettings)
		for profileType := range a.config.Base.Profiles {
			a.rescheduleChs[profileType] = make(chan ProfileSettings, 1)
		}

		a.registrationDone = make(chan struct{})

		if a.sender != nil {
			a.wg.Add(1)
			go a.registerWithServer()

			a.wg.Add(1)
			go a.configWatcherLoop()
		} else {
			close(a.registrationDone)
		}

		for profileType := range a.config.Base.Profiles {
			a.wg.Add(1)
			go a.profileCollectorLoop(profileType)
		}

		if a.config.Push.Heartbeat.Enabled && a.config.Push.Heartbeat.Interval > 0 {
			a.wg.Add(1)
			go a.runHeartbeat()
		}
	}

	// Store configs before releasing lock
	httpConfig := a.config.HTTP
	pullEnabled := a.config.IsPullEnabled()

	// Release lock before starting servers (they acquire their own locks)
	a.mu.Unlock()

	// Start pull mode gRPC server if configured
	if pullEnabled {
		if err := a.StartServer(); err != nil {
			log.Printf("[Profer] Failed to start pull server: %v", err)
		}
	}

	// Start HTTP pprof server if configured
	if httpConfig != nil {
		if err := a.StartHTTPServer(httpConfig.Port, httpConfig.Token); err != nil {
			log.Printf("[Profer] Failed to start HTTP server: %v", err)
		}
	}
}

func (a *Agent) performHandshake() error {
	connectCtx, connectCancel := context.WithTimeout(a.ctx, DefaultConnectTimeout)
	defer connectCancel()

	if err := a.sender.WaitForReady(connectCtx); err != nil {
		return fmt.Errorf("connection failed: %w", err)
	}

	handshakeCtx, handshakeCancel := context.WithTimeout(a.ctx, DefaultRPCTimeout)
	defer handshakeCancel()

	return a.sender.Handshake(handshakeCtx)
}

// Stop gracefully shuts down the agent.
// Waits for in-flight profile uploads to complete (up to 5 seconds).
// Safe to call multiple times.
func (a *Agent) Stop() {
	a.mu.Lock()
	if !a.running.Load() {
		a.mu.Unlock()
		return
	}
	a.running.Store(false)
	if a.cancel != nil {
		a.cancel()
	}
	a.mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_ = a.StopServer(ctx)
	_ = a.StopHTTPServer(ctx)

	a.wg.Wait()

	if a.sender != nil {
		_ = a.sender.Close()
	}
}

// IsRunning returns true if the agent is actively collecting profiles.
func (a *Agent) IsRunning() bool {
	return a.running.Load()
}

func (a *Agent) isPaused() bool {
	return a.paused.Load()
}

func (a *Agent) setPaused(p bool) {
	a.paused.Store(p)
}

func (a *Agent) isProfileTypeDisabledByServer(pt ProfileType) bool {
	if !a.serverConfigReceived.Load() {
		return false
	}

	profiles := a.serverEnabledProfiles.Load()
	if profiles == nil {
		return false
	}

	enabled, ok := profiles.(map[ProfileType]bool)
	if !ok {
		return false
	}

	return !enabled[pt]
}

func (a *Agent) setServerEnabledProfiles(profiles map[ProfileType]bool) {
	cp := make(map[ProfileType]bool, len(profiles))
	for k, v := range profiles {
		cp[k] = v
	}

	a.serverEnabledProfiles.Store(cp)
	a.serverConfigReceived.Store(true)
}

func (a *Agent) profileCollectorLoop(profileType ProfileType) {
	defer a.wg.Done()

	select {
	case <-a.ctx.Done():
		return
	case <-a.registrationDone:
	}

	select {
	case <-a.ctx.Done():
		return
	case <-time.After(a.getInitialDelay(profileType)):
	}

	interval := a.config.GetProfileInterval(profileType)
	duration := a.config.GetProfileDuration(profileType)

	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	a.rescheduleMu.RLock()
	rescheduleCh := a.rescheduleChs[profileType]
	a.rescheduleMu.RUnlock()

	a.collectAndSendProfile(profileType, duration)

	for {
		select {
		case <-a.ctx.Done():
			return
		case <-ticker.C:
			a.collectAndSendProfile(profileType, duration)
		case newSettings := <-rescheduleCh:
			if newSettings.Interval > 0 && newSettings.Interval != interval {
				interval = newSettings.Interval
				ticker.Reset(interval)
			}
			if newSettings.Duration > 0 {
				duration = newSettings.Duration
			}
			log.Printf(
				"[Profer] %s rescheduled: interval=%s duration=%s",
				profileType,
				interval,
				duration,
			)
		}
	}
}

func (a *Agent) getInitialDelay(profileType ProfileType) time.Duration {
	switch profileType {
	case ProfileTypeCPU:
		return 2 * time.Second
	case ProfileTypeHeap:
		return 3 * time.Second
	case ProfileTypeGoroutine:
		return 4 * time.Second
	case ProfileTypeAllocs:
		return 5 * time.Second
	case ProfileTypeBlock:
		return 6 * time.Second
	case ProfileTypeMutex:
		return 7 * time.Second
	case ProfileTypeThreadCreate:
		return 8 * time.Second
	default:
		return 5 * time.Second
	}
}

func (a *Agent) collectAndSendProfile(profileType ProfileType, duration time.Duration) {
	if a.isPaused() {
		return
	}

	if a.isProfileTypeDisabledByServer(profileType) {
		return
	}

	profile, err := a.collector.CollectWithDuration(a.ctx, profileType, duration)
	if err != nil {
		// Don't log error if context was cancelled (shutdown)
		if a.ctx.Err() != nil {
			return
		}
		a.handleError(fmt.Errorf("collect %s: %w", profileType, err))
		return
	}

	if err := a.sender.Send(a.ctx, profile); err != nil {
		if errors.Is(err, ErrTargetDeleted) {
			log.Printf("[Profer] Target archived by server, pausing collection.")
			a.setPaused(true)
			return
		}
		if errors.Is(err, ErrUnauthorized) {
			log.Printf("\n" +
				"[Profer] ========================================\n" +
				"[Profer] AUTHENTICATION FAILED\n" +
				"[Profer] ========================================\n" +
				"[Profer] The API token was rejected by the server.\n" +
				"[Profer] The token may have been revoked or expired.\n" +
				"[Profer] ========================================\n" +
				"[Profer] Stopping agent. No more profiles will be sent.\n" +
				"[Profer] ========================================\n")
			a.setPaused(true)
			return
		}
		a.handleError(fmt.Errorf("send %s: %w", profileType, err))
	}
}

func (a *Agent) handleError(err error) {
	if a.config.Base.OnError != nil {
		a.config.Base.OnError(err)
	}
}

func (a *Agent) registerWithServer() {
	defer a.wg.Done()
	defer close(a.registrationDone)

	connectCtx, connectCancel := context.WithTimeout(a.ctx, DefaultConnectTimeout)
	err := a.sender.WaitForReady(connectCtx)
	connectCancel()

	if err != nil {
		if a.ctx.Err() == nil {
			log.Printf("[Profer] Could not connect to server for registration: %v", err)
		}
		return
	}

	rpcCtx, rpcCancel := context.WithTimeout(a.ctx, DefaultRPCTimeout)
	result, err := a.sender.RegisterAgent(rpcCtx, a.config)
	rpcCancel()

	if err != nil {
		if a.ctx.Err() == nil {
			log.Printf("[Profer] Registration failed: %v", err)
		}
		return
	}

	log.Printf("[Profer] Registered with server, target_id=%s, config_source=%s, config_changed=%v",
		result.TargetID, result.ConfigSource, result.ConfigChanged)

	if result.ConfigSource == "ui" && result.ServerConfig != nil {
		log.Printf("[Profer] Applying UI override config from server (forced)")
		a.applyDynamicConfigForced(result.ServerConfig)
	} else if result.ServerConfig != nil {
		serverProfiles := make(map[ProfileType]bool)
		for ptStr := range result.ServerConfig.Profiles {
			serverProfiles[ProfileType(ptStr)] = true
		}
		a.setServerEnabledProfiles(serverProfiles)
	}
}

func (a *Agent) configWatcherLoop() {
	defer a.wg.Done()

	backoff := time.Second
	const maxBackoff = 2 * time.Minute

	for {
		select {
		case <-a.ctx.Done():
			return
		default:
		}

		receivedAny, err := a.watchProvisioningStream()
		if a.ctx.Err() != nil {
			return
		}

		if receivedAny {
			backoff = time.Second
		}

		if err != nil {
			log.Printf("[Profer] Config stream disconnected: %v, reconnecting in %s", err, backoff)
		}

		select {
		case <-a.ctx.Done():
			return
		case <-time.After(backoff):
		}

		backoff = min(backoff*2, maxBackoff)
	}
}

func (a *Agent) watchProvisioningStream() (receivedAny bool, err error) {
	stream, err := a.sender.WatchProvisioning(a.ctx)
	if err != nil {
		return false, fmt.Errorf("open stream: %w", err)
	}

	for {
		resp, err := stream.Recv()
		if err != nil {
			return receivedAny, fmt.Errorf("recv: %w", err)
		}

		receivedAny = true
		a.applyDynamicConfig(resp)
	}
}

func (a *Agent) applyDynamicConfig(resp *pb.ProvisioningResponse) {
	a.applyDynamicConfigWithForce(resp, resp.IsUiOverride)
}

func (a *Agent) applyDynamicConfigForced(resp *pb.ProvisioningResponse) {
	a.applyDynamicConfigWithForce(resp, true)
}

func (a *Agent) applyDynamicConfigWithForce(resp *pb.ProvisioningResponse, force bool) {
	if force {
		a.config.applyRemoteConfigForced(resp)
		log.Printf("[Profer] UI override config applied (forced).")
	} else {
		overridden := a.config.applyRemoteConfig(resp)
		if len(overridden) > 0 {
			log.Printf("[Profer] Config update received. Locally overridden: %v", overridden)
		} else {
			log.Printf("[Profer] Config update applied.")
		}
	}

	serverProfiles := make(map[ProfileType]bool)
	for ptStr := range resp.Profiles {
		serverProfiles[ProfileType(ptStr)] = true
	}
	a.setServerEnabledProfiles(serverProfiles)
	log.Printf("[Profer] Server-enabled profiles: %v", serverProfiles)

	for ptStr, remote := range resp.Profiles {
		pt := ProfileType(ptStr)
		if !force && a.localOverrides[pt] {
			continue
		}

		// Update collector settings (rates, debug, forceGC)
		settings := ProfileSettings{
			Interval:          time.Duration(remote.IntervalNs),
			Duration:          time.Duration(remote.DurationNs),
			Rate:              int(remote.Rate),
			Debug:             int(remote.Debug),
			ForceGCBeforeHeap: remote.ForceGcBeforeHeap,
		}
		a.collector.UpdateProfileSettings(pt, settings)

		a.rescheduleMu.RLock()
		ch, exists := a.rescheduleChs[pt]
		a.rescheduleMu.RUnlock()

		if exists {
			select {
			case ch <- settings:
			default:
			}
		} else {
			a.startDynamicCollector(pt, remote)
		}
	}

	if !resp.Enabled {
		if !a.isPaused() {
			log.Printf("[profer-agent] Collection paused by server.")
			a.setPaused(true)
		}
	} else if a.isPaused() {
		log.Printf("[profer-agent] Collection resumed by server.")
		a.setPaused(false)
	}
}

func (a *Agent) startDynamicCollector(pt ProfileType, settings *pb.ProvisioningProfileSettings) {
	a.rescheduleMu.Lock()
	if _, exists := a.rescheduleChs[pt]; exists {
		a.rescheduleMu.Unlock()
		return
	}

	ch := make(chan ProfileSettings, 1)
	a.rescheduleChs[pt] = ch
	a.rescheduleMu.Unlock()

	profileSettings := ProfileSettings{
		Interval:          time.Duration(settings.IntervalNs),
		Duration:          time.Duration(settings.DurationNs),
		Rate:              int(settings.Rate),
		Debug:             int(settings.Debug),
		ForceGCBeforeHeap: settings.ForceGcBeforeHeap,
	}
	a.config.Base.Profiles[pt] = profileSettings
	a.collector.UpdateProfileSettings(pt, profileSettings)

	log.Printf("[Profer] Starting dynamic collector for new profile type: %s", pt)

	a.wg.Add(1)
	go a.profileCollectorLoop(pt)
}

func (a *Agent) runHeartbeat() {
	defer a.wg.Done()

	interval := a.config.Push.Heartbeat.Interval
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	a.sendHeartbeat()

	for {
		select {
		case <-a.ctx.Done():
			return
		case <-ticker.C:
			if newInterval := a.sendHeartbeat(); newInterval > 0 {
				ticker.Reset(newInterval)
			}
		}
	}
}

func (a *Agent) sendHeartbeat() time.Duration {
	metadata := a.collector.CollectMetadata()
	newInterval, err := a.sender.SendHeartbeat(a.ctx, metadata)
	if err != nil {
		a.handleError(fmt.Errorf("heartbeat: %w", err))
		return 0
	}
	return newInterval
}

// MustStart creates and starts an agent with the given configuration.
// Panics if creation fails. For error handling, use New() + Start().
//
// Example:
//
//	agent := agent.MustStart(&agent.Config{...})
//	defer agent.Stop()
func MustStart(cfg *Config) *Agent {
	agent, err := New(cfg)
	if err != nil {
		panic(fmt.Sprintf("agent: failed to create: %v", err))
	}
	agent.Start()

	return agent
}

var (
	globalAgent *Agent
	globalMu    sync.Mutex
)

// StartGlobal creates and starts a global agent instance.
// Useful for simple applications that only need one agent.
// Call StopGlobal() on shutdown.
//
// Example:
//
//	func main() {
//	    err := agent.StartGlobal(&agent.Config{...})
//	    if err != nil {
//	        log.Fatal(err)
//	    }
//	    defer agent.StopGlobal()
//	    // ...
//	}
func StartGlobal(cfg *Config) error {
	globalMu.Lock()
	defer globalMu.Unlock()

	if globalAgent != nil {
		return nil
	}

	agent, err := New(cfg)
	if err != nil {
		return err
	}

	globalAgent = agent
	globalAgent.Start()
	return nil
}

// StopGlobal stops the global agent created by StartGlobal.
func StopGlobal() {
	globalMu.Lock()
	defer globalMu.Unlock()

	if globalAgent != nil {
		globalAgent.Stop()
		globalAgent = nil
	}
}
