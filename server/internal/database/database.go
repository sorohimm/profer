package database

import (
	"context"
)

type Database interface {
	HealthCheck(ctx context.Context) error
	Close() error
	Migrate(ctx context.Context) error
}
