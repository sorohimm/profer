package agent

import "time"

// CPUSettings configures CPU profiling.
// Use with Builder.CPUProfile() for detailed control.
type CPUSettings struct {
	// Interval is how often to collect CPU profiles.
	Interval time.Duration

	// Duration is how long each CPU profile runs.
	// Must be less than Interval. Typical: 10s.
	Duration time.Duration

	// Hz is the sampling rate in samples per second.
	// Range: 1-1000. Higher values = more accurate but more overhead.
	// Typical: 100.
	Hz int
}

// HeapSettings configures heap memory profiling.
// Use with Builder.HeapProfile() for detailed control.
type HeapSettings struct {
	// Interval is how often to collect heap profiles.
	Interval time.Duration

	// SampleBytes is the allocation sampling rate.
	// One sample per N bytes allocated. Default: 524288 (512KB).
	// Lower values = more samples, more accurate, more overhead.
	SampleBytes int

	// ForceGC runs garbage collection before profiling.
	// Set to true for accurate in-use memory (recommended).
	ForceGC bool
}

// GoroutineSettings configures goroutine stack trace profiling.
// Use with Builder.GoroutineProfile() for detailed control.
type GoroutineSettings struct {
	// Interval is how often to collect goroutine profiles.
	Interval time.Duration

	// Debug controls output format:
	//   0 = binary pprof format (for flamegraphs)
	//   1 = text format (human-readable stacks)
	//   2 = text format with goroutine labels
	Debug int
}

// AllocsSettings configures allocation profiling.
// Shows all allocations since program start (unlike heap which shows in-use).
type AllocsSettings struct {
	// Interval is how often to collect allocation profiles.
	Interval time.Duration

	// SampleBytes is the allocation sampling rate.
	// One sample per N bytes allocated.
	SampleBytes int
}

// BlockSettings configures block profiling.
// Shows where goroutines block on synchronization primitives.
type BlockSettings struct {
	// Interval is how often to collect block profiles.
	Interval time.Duration

	// ThresholdNs is the minimum blocking duration to report (nanoseconds).
	// Set to 1 to report all blocking events.
	// This value is passed to runtime.SetBlockProfileRate.
	ThresholdNs int
}

// MutexSettings configures mutex contention profiling.
// Shows where goroutines wait for locks.
type MutexSettings struct {
	// Interval is how often to collect mutex profiles.
	Interval time.Duration

	// Fraction is the sampling rate: 1/N of contention events are sampled.
	// Set to 1 to sample all events.
	// This value is passed to runtime.SetMutexProfileFraction.
	Fraction int
}

// TraceSettings configures execution trace collection.
// Traces capture detailed runtime events and can be viewed with: go tool trace
type TraceSettings struct {
	// Interval is how often to collect traces.
	Interval time.Duration

	// Duration is how long each trace runs.
	// Must be less than Interval. Typical: 5s.
	Duration time.Duration
}

// ThreadCreateSettings configures thread creation profiling.
// Shows stack traces that led to OS thread creation.
type ThreadCreateSettings struct {
	// Interval is how often to collect thread creation profiles.
	Interval time.Duration
}
