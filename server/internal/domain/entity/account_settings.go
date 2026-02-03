package entity

import "time"

type AccountSettings struct {
	CreatedAt              time.Time
	UpdatedAt              time.Time
	ID                     string
	TotalStorageLimitBytes int64
	TotalStorageUsedBytes  int64
}

func DefaultAccountSettings() *AccountSettings {
	now := time.Now()
	return &AccountSettings{
		ID:                     "default",
		TotalStorageLimitBytes: 100 * 1024 * 1024 * 1024,
		TotalStorageUsedBytes:  0,
		CreatedAt:              now,
		UpdatedAt:              now,
	}
}

func (a *AccountSettings) StorageAvailable() int64 {
	if a.TotalStorageLimitBytes <= 0 {
		return -1
	}
	available := a.TotalStorageLimitBytes - a.TotalStorageUsedBytes
	if available < 0 {
		return 0
	}
	return available
}

func (a *AccountSettings) CanStoreBytes(bytes int64) bool {
	if a.TotalStorageLimitBytes <= 0 {
		return true
	}
	return a.TotalStorageUsedBytes+bytes <= a.TotalStorageLimitBytes
}

func (a *AccountSettings) StorageUsagePercent() float64 {
	if a.TotalStorageLimitBytes <= 0 {
		return 0
	}
	return float64(a.TotalStorageUsedBytes) / float64(a.TotalStorageLimitBytes) * 100
}
