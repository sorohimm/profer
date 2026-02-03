package in

import (
	"context"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/pkg/pprof"
)

type ProfileService interface {
	CollectProfile(ctx context.Context, req Profile) (*entity.Profile, error)
	Get(ctx context.Context, id string) (*entity.Profile, error)
	GetRaw(ctx context.Context, id string) ([]byte, error)
	List(ctx context.Context, filter ProfileFilter) (*ProfileList, error)
	GetChartData(
		ctx context.Context,
		targetID string,
		startTime, endTime *time.Time,
		maxPoints int,
	) (map[valueobject.ProfileType][]*entity.Profile, int64, error)
	Delete(ctx context.Context, id string) error
	CompareProfiles(ctx context.Context, baseID, targetID, sampleType string) (*entity.ProfileComparison, error)
	GetFlameGraph(ctx context.Context, id string, sampleType string) (*FlameGraph, error)
	GetDiffFlameGraph(ctx context.Context, baseID, targetID, sampleType string) (*FlameGraph, error)
}

type Profile struct {
	TargetID    string
	ProfileType valueobject.ProfileType
	Duration    time.Duration
}

type TimeRange struct {
	StartTime time.Time
	EndTime   time.Time
	ID        string
}

type ProfileFilter struct {
	StartTime    *time.Time
	EndTime      *time.Time
	TargetID     string
	ProfileTypes []valueobject.ProfileType
	Intervals    []TimeRange
	Limit        int
	Offset       int
}

type ProfileList struct {
	IntervalCounts map[string]int64
	Profiles       []*entity.Profile
	Total          int64
}

type FlameGraph struct {
	Root         *pprof.EnrichedNode      `json:"root"`
	TopFunctions []pprof.TopFunctionEntry `json:"topFunctions"`
	Profile      FlameGraphMeta           `json:"profile"`
	Stats        pprof.Stats              `json:"stats"`
}

type FlameGraphMeta struct {
	Metadata             *ProfileMeta           `json:"metadata,omitempty"`
	Type                 string                 `json:"type"`
	SampleType           string                 `json:"sampleType"`
	Unit                 string                 `json:"unit"`
	CapturedAt           string                 `json:"capturedAt"`
	Duration             string                 `json:"duration,omitempty"`
	AvailableSampleTypes []pprof.SampleTypeInfo `json:"availableSampleTypes,omitempty"`
	TotalValue           int64                  `json:"totalValue"`
}

type ProfileMeta struct {
	GoVersion   string `json:"goVersion,omitempty"`
	RuntimeOS   string `json:"runtimeOs,omitempty"`
	RuntimeArch string `json:"runtimeArch,omitempty"`
}
