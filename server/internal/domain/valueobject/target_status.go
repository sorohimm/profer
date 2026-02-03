package valueobject

import "time"

type TargetOnlineStatus string

const (
	StatusOnline  TargetOnlineStatus = "online"
	StatusStale   TargetOnlineStatus = "stale"
	StatusOffline TargetOnlineStatus = "offline"
	StatusUnknown TargetOnlineStatus = "unknown"
)

const (
	OnlineThreshold = 1 * time.Minute
	StaleThreshold  = 5 * time.Minute
)

func CalculateOnlineStatus(lastSeenAt *time.Time) TargetOnlineStatus {
	if lastSeenAt == nil {
		return StatusUnknown
	}
	elapsed := time.Since(*lastSeenAt)
	switch {
	case elapsed < OnlineThreshold:
		return StatusOnline
	case elapsed < StaleThreshold:
		return StatusStale
	default:
		return StatusOffline
	}
}

func OnlineThresholdSeconds() int {
	return int(OnlineThreshold.Seconds())
}
