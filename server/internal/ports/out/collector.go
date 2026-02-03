package out

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type Collector interface {
	Collect(
		ctx context.Context,
		target *entity.Target,
		profileType valueobject.ProfileType,
		duration time.Duration,
	) ([]byte, error)
	TestConnection(ctx context.Context, target *entity.Target) (*ConnectionResult, error)
	CollectWithMetadata(
		ctx context.Context,
		target *entity.Target,
		profileType valueobject.ProfileType,
		duration time.Duration,
	) (*CollectionResult, error)
}

type ConnectionResult struct {
	Error             string
	AvailableProfiles []valueobject.ProfileType
	ResponseTime      time.Duration
	StatusCode        int
	Reachable         bool
}

type CollectionResult struct {
	Metadata     entity.ProfileMetadata
	CollectedAt  time.Time
	SampleValues map[string]entity.SampleValue
	Unit         string
	Data         []byte
	ResponseTime time.Duration
	TotalValue   int64
}

type CollectorConfig struct {
	Timeout        time.Duration
	MaxRetries     int
	RetryDelay     time.Duration
	WorkerPoolSize int
	MaxConcurrent  int
}
