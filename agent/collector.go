package agent

import (
	"context"
	"fmt"
	"runtime"
	"runtime/pprof"
	"runtime/trace"
	"sync"
	"time"
)

type CollectedProfile struct {
	CollectedAt time.Time
	Type        ProfileType
	Data        []byte
	Metadata    ProfileMetadata
	Duration    time.Duration
}

type ProfileMetadata struct {
	MemStats     *MemoryStats `json:"mem_stats,omitempty"`
	GoVersion    string       `json:"go_version"`
	RuntimeOS    string       `json:"runtime_os"`
	RuntimeArch  string       `json:"runtime_arch"`
	NumGoroutine int          `json:"num_goroutine"`
	NumCPU       int          `json:"num_cpu"`
}

type MemoryStats struct {
	Alloc      uint64 `json:"alloc"`
	TotalAlloc uint64 `json:"total_alloc"`
	Sys        uint64 `json:"sys"`
	NumGC      uint32 `json:"num_gc"`
	HeapAlloc  uint64 `json:"heap_alloc"`
	HeapSys    uint64 `json:"heap_sys"`
	HeapInuse  uint64 `json:"heap_inuse"`
}

type collector struct {
	lastMemStatsAt  time.Time
	profiles        map[ProfileType]ProfileSettings
	cachedMemStats  *MemoryStats
	memStatsRefresh chan struct{}
	memStatsMu      sync.RWMutex
	cpuMu           sync.Mutex
	cpuActive       bool
}

func newCollector(cfg *BaseConfig) *collector {
	c := &collector{
		profiles:        cfg.Profiles,
		memStatsRefresh: make(chan struct{}, 1),
	}

	if cpuSettings, ok := cfg.Profiles[ProfileTypeCPU]; ok && cpuSettings.Rate > 0 && cpuSettings.Rate != DefaultCPUProfileRate {
		runtime.SetCPUProfileRate(cpuSettings.Rate)
	}
	if blockSettings, ok := cfg.Profiles[ProfileTypeBlock]; ok && blockSettings.Rate > 0 {
		runtime.SetBlockProfileRate(blockSettings.Rate)
	}
	if mutexSettings, ok := cfg.Profiles[ProfileTypeMutex]; ok && mutexSettings.Rate > 0 {
		runtime.SetMutexProfileFraction(mutexSettings.Rate)
	}
	if heapSettings, ok := cfg.Profiles[ProfileTypeHeap]; ok && heapSettings.Rate > 0 {
		runtime.MemProfileRate = heapSettings.Rate
	}

	c.refreshMemStatsSync()

	return c
}

func (c *collector) getMemStatsCached() *MemoryStats {
	c.memStatsMu.RLock()
	stats := c.cachedMemStats
	isStale := time.Since(c.lastMemStatsAt) > MemStatsCacheTTL
	c.memStatsMu.RUnlock()

	if isStale {
		select {
		case c.memStatsRefresh <- struct{}{}:
		default:
		}
	}

	return stats
}

func (c *collector) refreshMemStatsSync() {
	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)

	c.memStatsMu.Lock()
	c.cachedMemStats = &MemoryStats{
		Alloc:      ms.Alloc,
		TotalAlloc: ms.TotalAlloc,
		Sys:        ms.Sys,
		NumGC:      ms.NumGC,
		HeapAlloc:  ms.HeapAlloc,
		HeapSys:    ms.HeapSys,
		HeapInuse:  ms.HeapInuse,
	}
	c.lastMemStatsAt = time.Now()
	c.memStatsMu.Unlock()
}

func (c *collector) RunMemStatsRefresher(ctx context.Context) {
	ticker := time.NewTicker(MemStatsCacheTTL)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			c.refreshMemStatsSync()
		case <-c.memStatsRefresh:
			c.refreshMemStatsSync()
		}
	}
}

func (c *collector) collectMetadataFast() ProfileMetadata {
	return ProfileMetadata{
		GoVersion:    runtime.Version(),
		RuntimeOS:    runtime.GOOS,
		RuntimeArch:  runtime.GOARCH,
		NumGoroutine: runtime.NumGoroutine(),
		NumCPU:       runtime.NumCPU(),
		MemStats:     c.getMemStatsCached(),
	}
}

func (c *collector) CollectMetadata() *ProfileMetadata {
	metadata := c.collectMetadataFast()
	return &metadata
}

func (c *collector) UpdateProfileSettings(pt ProfileType, settings ProfileSettings) {
	c.profiles[pt] = settings

	// Apply runtime settings for rates
	if settings.Rate > 0 {
		switch pt {
		case ProfileTypeCPU:
			runtime.SetCPUProfileRate(settings.Rate)
		case ProfileTypeBlock:
			runtime.SetBlockProfileRate(settings.Rate)
		case ProfileTypeMutex:
			runtime.SetMutexProfileFraction(settings.Rate)
		case ProfileTypeHeap, ProfileTypeAllocs:
			runtime.MemProfileRate = settings.Rate
		}
	}
}

func (c *collector) Collect(ctx context.Context, profileType ProfileType) (*CollectedProfile, error) {
	return c.CollectWithDuration(ctx, profileType, 0)
}

func (c *collector) CollectWithDuration(
	ctx context.Context,
	profileType ProfileType,
	duration time.Duration,
) (*CollectedProfile, error) {
	switch profileType {
	case ProfileTypeCPU:
		if duration == 0 {
			duration = DefaultCPUProfileDuration
		}
		return c.collectCPU(ctx, duration)

	case ProfileTypeTrace:
		if duration == 0 {
			duration = DefaultTraceProfileDuration
		}
		return c.collectTrace(ctx, duration)

	case ProfileTypeGoroutine:
		debug := 0
		if settings, ok := c.profiles[ProfileTypeGoroutine]; ok {
			debug = settings.Debug
		}
		return c.collectPprofProfile(profileType, debug)

	case ProfileTypeHeap:
		if settings, ok := c.profiles[ProfileTypeHeap]; ok && settings.ForceGCBeforeHeap {
			runtime.GC()
		}
		return c.collectPprofProfile(profileType, 0)

	case ProfileTypeAllocs, ProfileTypeBlock, ProfileTypeMutex, ProfileTypeThreadCreate:
		return c.collectPprofProfile(profileType, 0)

	default:
		return c.collectPprofProfile(ProfileTypeHeap, 0)
	}
}

func (c *collector) collectPprofProfile(pt ProfileType, debug int) (*CollectedProfile, error) {
	pprofName, ok := profileToPprof[pt]
	if !ok {
		return nil, fmt.Errorf("unknown profile type: %s", pt)
	}

	p := pprof.Lookup(pprofName)
	if p == nil {
		return nil, fmt.Errorf("pprof profile not found: %s", pprofName)
	}

	buf := getProfileBuffer()
	startTime := time.Now()

	if err := p.WriteTo(buf, debug); err != nil {
		putProfileBuffer(buf)
		return nil, fmt.Errorf("write %s profile: %w", pprofName, err)
	}

	data := make([]byte, buf.Len())
	copy(data, buf.Bytes())
	putProfileBuffer(buf)

	return &CollectedProfile{
		Type:        pt,
		Data:        data,
		CollectedAt: startTime,
		Duration:    0,
		Metadata:    c.collectMetadataFast(),
	}, nil
}

func (c *collector) collectCPU(ctx context.Context, duration time.Duration) (*CollectedProfile, error) {
	c.cpuMu.Lock()
	if c.cpuActive {
		c.cpuMu.Unlock()
		return nil, ErrCPUProfileInProgress
	}
	c.cpuActive = true
	c.cpuMu.Unlock()

	defer func() {
		c.cpuMu.Lock()
		c.cpuActive = false
		c.cpuMu.Unlock()
	}()

	buf := getProfileBuffer()
	startTime := time.Now()

	if err := pprof.StartCPUProfile(buf); err != nil {
		putProfileBuffer(buf)
		return nil, err
	}

	// Use select to allow cancellation during profiling
	timer := time.NewTimer(duration)
	select {
	case <-ctx.Done():
		timer.Stop()
		pprof.StopCPUProfile()
		putProfileBuffer(buf)
		return nil, ctx.Err()
	case <-timer.C:
	}
	pprof.StopCPUProfile()

	actualDuration := time.Since(startTime)

	data := make([]byte, buf.Len())
	copy(data, buf.Bytes())
	putProfileBuffer(buf)

	return &CollectedProfile{
		Type:        ProfileTypeCPU,
		Data:        data,
		CollectedAt: startTime,
		Duration:    actualDuration,
		Metadata:    c.collectMetadataFast(),
	}, nil
}

func (c *collector) collectTrace(ctx context.Context, duration time.Duration) (*CollectedProfile, error) {
	buf := getProfileBuffer()
	startTime := time.Now()

	if err := trace.Start(buf); err != nil {
		putProfileBuffer(buf)
		return nil, err
	}

	// Use select to allow cancellation during tracing
	timer := time.NewTimer(duration)
	select {
	case <-ctx.Done():
		timer.Stop()
		trace.Stop()
		putProfileBuffer(buf)
		return nil, ctx.Err()
	case <-timer.C:
	}
	trace.Stop()

	data := make([]byte, buf.Len())
	copy(data, buf.Bytes())
	putProfileBuffer(buf)

	return &CollectedProfile{
		Type:        ProfileTypeTrace,
		Data:        data,
		CollectedAt: startTime,
		Duration:    time.Since(startTime),
		Metadata:    c.collectMetadataFast(),
	}, nil
}
