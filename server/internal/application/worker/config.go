package worker

import "time"

type Config struct {
	InstanceID   string
	Concurrency  int
	LockDuration time.Duration
	PollInterval time.Duration
}

func DefaultConfig() Config {
	return Config{
		Concurrency:  10,
		LockDuration: 2 * time.Minute,
		PollInterval: 5 * time.Second,
		InstanceID:   "",
	}
}
