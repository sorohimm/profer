package agent

import "time"

// Preset represents a predefined profile configuration.
// Use with Builder.Preset() for quick setup.
type Preset int

const (
	// PresetLowOverhead collects only CPU and Heap profiles
	// with 60-second intervals. Minimal performance impact.
	PresetLowOverhead Preset = iota

	// PresetProduction collects CPU, Heap, and Goroutine profiles
	// with 30-second intervals. Good balance of visibility and overhead.
	PresetProduction

	// PresetDebug collects all profile types with 10-second intervals.
	// Higher overhead, use for troubleshooting only.
	PresetDebug
)

func (p Preset) String() string {
	switch p {
	case PresetLowOverhead:
		return "low-overhead"
	case PresetProduction:
		return "production"
	case PresetDebug:
		return "debug"
	default:
		return "unknown"
	}
}

var presetConfigs = map[Preset]map[ProfileType]ProfileSettings{
	PresetLowOverhead: {
		ProfileTypeCPU: {
			Interval: 60 * time.Second,
			Duration: 10 * time.Second,
			Rate:     DefaultCPUProfileRate,
		},
		ProfileTypeHeap: {
			Interval:          60 * time.Second,
			Rate:              DefaultMemProfileRate,
			ForceGCBeforeHeap: true,
		},
	},
	PresetProduction: {
		ProfileTypeCPU: {
			Interval: 30 * time.Second,
			Duration: 10 * time.Second,
			Rate:     DefaultCPUProfileRate,
		},
		ProfileTypeHeap: {
			Interval:          30 * time.Second,
			Rate:              DefaultMemProfileRate,
			ForceGCBeforeHeap: true,
		},
		ProfileTypeGoroutine: {
			Interval: 30 * time.Second,
		},
	},
	PresetDebug: {
		ProfileTypeCPU: {
			Interval: 10 * time.Second,
			Duration: 5 * time.Second,
			Rate:     DefaultCPUProfileRate,
		},
		ProfileTypeHeap: {
			Interval:          10 * time.Second,
			Rate:              DefaultMemProfileRate,
			ForceGCBeforeHeap: true,
		},
		ProfileTypeGoroutine: {
			Interval: 10 * time.Second,
			Debug:    1,
		},
		ProfileTypeAllocs: {
			Interval: 10 * time.Second,
			Rate:     DefaultMemProfileRate,
		},
		ProfileTypeBlock: {
			Interval: 10 * time.Second,
			Rate:     DefaultBlockProfileRate,
		},
		ProfileTypeMutex: {
			Interval: 10 * time.Second,
			Rate:     DefaultMutexProfileFraction,
		},
		ProfileTypeThreadCreate: {
			Interval: 30 * time.Second,
		},
		ProfileTypeTrace: {
			Interval: 30 * time.Second,
			Duration: 5 * time.Second,
		},
	},
}

func getPresetProfiles(p Preset) map[ProfileType]ProfileSettings {
	source, ok := presetConfigs[p]
	if !ok {
		return nil
	}
	result := make(map[ProfileType]ProfileSettings, len(source))
	for k, v := range source {
		result[k] = v
	}
	return result
}
