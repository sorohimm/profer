package agent

import "time"

// Default timing constants for profile collection.
const (
	// DefaultProfileInterval is how often profiles are collected.
	DefaultProfileInterval = 60 * time.Second

	// DefaultCPUProfileDuration is how long each CPU profile runs.
	DefaultCPUProfileDuration = 10 * time.Second

	// DefaultTraceProfileDuration is how long each trace runs.
	DefaultTraceProfileDuration = 5 * time.Second

	// MinCPUProfileDuration is the minimum allowed CPU profile duration.
	MinCPUProfileDuration = 1 * time.Second

	// MaxCPUProfileDuration is the maximum allowed CPU profile duration.
	MaxCPUProfileDuration = 60 * time.Second

	// MinProfileInterval is the minimum allowed interval between profiles.
	MinProfileInterval = 1 * time.Second
)

const (
	DefaultInterval    = DefaultProfileInterval
	DefaultCPUDuration = DefaultCPUProfileDuration
)

// Default profiling rates. These control sampling granularity.
const (
	// DefaultCPUProfileRate is the CPU sampling rate in Hz.
	// 100 means 100 samples per second.
	DefaultCPUProfileRate = 100

	// DefaultBlockProfileRate is the minimum blocking duration to report (ns).
	// 1 means report all blocking events.
	DefaultBlockProfileRate = 1

	// DefaultMutexProfileFraction controls mutex contention sampling.
	// 1 means sample all contention events.
	DefaultMutexProfileFraction = 1

	// DefaultMemProfileRate is bytes between memory allocation samples.
	// 524288 (512KB) means sample ~1 per 512KB allocated.
	DefaultMemProfileRate = 524288
)

// Connection and retry defaults.
const (
	// DefaultMaxRetries is how many times to retry failed sends.
	DefaultMaxRetries = 3

	// DefaultRetryDelay is the initial delay between retries.
	DefaultRetryDelay = 1 * time.Second

	// DefaultPullPort is the default gRPC port for pull mode.
	DefaultPullPort = 6060

	// DefaultHeartbeatInterval is how often heartbeats are sent.
	DefaultHeartbeatInterval = 30 * time.Second

	// DefaultConnectTimeout is how long to wait for initial connection.
	DefaultConnectTimeout = 30 * time.Second

	// DefaultRPCTimeout is the timeout for individual RPC calls.
	DefaultRPCTimeout = 5 * time.Second

	// MaxGRPCMessageSize is the maximum gRPC message size (64MB).
	MaxGRPCMessageSize = 64 * 1024 * 1024
)

const (
	MemStatsCacheTTL       = 5 * time.Second
	ProfileBufferInitSize  = 256 * 1024
	CompressBufferInitSize = 128 * 1024
	MaxPooledBufferSize    = 1024 * 1024
)

const ChunkSize = 64 * 1024

const MetadataKeyProferToken = "x-profer-token"

var profileToPprof = map[ProfileType]string{
	ProfileTypeCPU:          "profile",
	ProfileTypeHeap:         "heap",
	ProfileTypeGoroutine:    "goroutine",
	ProfileTypeAllocs:       "allocs",
	ProfileTypeBlock:        "block",
	ProfileTypeMutex:        "mutex",
	ProfileTypeThreadCreate: "threadcreate",
}

var defaultDurations = map[ProfileType]time.Duration{
	ProfileTypeCPU:   DefaultCPUProfileDuration,
	ProfileTypeTrace: DefaultTraceProfileDuration,
}

func getDefaultDuration(pt ProfileType) time.Duration {
	if d, ok := defaultDurations[pt]; ok {
		return d
	}
	return 0
}
