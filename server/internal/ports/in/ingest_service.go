package in

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type IngestService interface {
	Ingest(ctx context.Context, req IngestProfileDTO) (*entity.Profile, error)
	GetOrCreateService(ctx context.Context, projectID, serviceName string, labels map[string]string) (string, error)
}

type IngestProfileDTO struct {
	CollectedAt time.Time
	Labels      map[string]string
	ServiceName string
	ProjectID   string
	ProfileType valueobject.ProfileType
	Data        []byte
	Metadata    IngestMetadata
	Duration    time.Duration
	Compressed  bool
}

type IngestMetadata struct {
	MemStats     *IngestMemStats
	GoVersion    string
	RuntimeOS    string
	RuntimeArch  string
	NumGoroutine int
	NumCPU       int
}

type IngestMemStats struct {
	Alloc      uint64
	TotalAlloc uint64
	Sys        uint64
	HeapAlloc  uint64
	HeapSys    uint64
	HeapInuse  uint64
	NumGC      uint32
}

type IngestResult struct {
	ID   string
	Size int64
}
