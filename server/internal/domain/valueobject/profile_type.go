package valueobject

type ProfileType string

const (
	ProfileTypeCPU       ProfileType = "cpu"
	ProfileTypeHeap      ProfileType = "heap"
	ProfileTypeGoroutine ProfileType = "goroutine"
	ProfileTypeBlock     ProfileType = "block"
	ProfileTypeMutex     ProfileType = "mutex"
	ProfileTypeAllocs    ProfileType = "allocs"
	ProfileTypeTrace     ProfileType = "trace"
)

func (pt ProfileType) Valid() bool {
	switch pt {
	case ProfileTypeCPU, ProfileTypeHeap, ProfileTypeGoroutine,
		ProfileTypeBlock, ProfileTypeMutex, ProfileTypeAllocs, ProfileTypeTrace:
		return true
	}
	return false
}

func (pt ProfileType) RequiresDuration() bool {
	return pt == ProfileTypeCPU || pt == ProfileTypeTrace
}

func (pt ProfileType) DefaultDurationSeconds() int {
	switch pt {
	case ProfileTypeCPU:
		return 30
	case ProfileTypeTrace:
		return 5
	default:
		return 0
	}
}
