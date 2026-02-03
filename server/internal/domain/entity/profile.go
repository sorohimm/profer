package entity

import (
	"time"

	"github.com/sorohimm/profer/server/internal/domain/valueobject"
)

type Profile struct {
	Metadata     ProfileMetadata
	CollectedAt  time.Time
	SampleValues map[string]SampleValue
	ID           string
	TargetID     string
	Type         valueobject.ProfileType
	StoragePath  string
	Unit         string
	Data         []byte
	Size         int64
	TotalValue   int64
	Duration     time.Duration
}

type SampleValue struct {
	Unit  string `json:"unit"`
	Value int64  `json:"value"`
}

type ProfileMetadata struct {
	MemStats     *MemoryStats
	GoVersion    string
	RuntimeOS    string
	RuntimeArch  string
	NumGoroutine int
}

type MemoryStats struct {
	Alloc      uint64
	TotalAlloc uint64
	Sys        uint64
	NumGC      uint32
}

func NewProfile(targetID string, profileType valueobject.ProfileType, data []byte) *Profile {
	return &Profile{
		ID:          valueobject.NewID(),
		TargetID:    targetID,
		Type:        profileType,
		Data:        data,
		Size:        int64(len(data)),
		CollectedAt: time.Now(),
	}
}

type ProfileComparison struct {
	BaseProfile   *Profile
	TargetProfile *Profile
	DiffData      []byte
	Hotspots      []Hotspot
	Summary       ComparisonSummary
}

type Hotspot struct {
	SelfDeltaPercent *float64
	CumDeltaPercent  *float64
	FunctionName     string
	File             string
	Package          string
	DeltaType        string
	Line             int
	BaseSelf         int64
	TargetSelf       int64
	SelfDelta        int64
	BaseCum          int64
	TargetCum        int64
	CumDelta         int64
}

type ComparisonSummary struct {
	NewFunctions     []Hotspot
	RemovedFunctions []Hotspot
	TopGrowers       []Hotspot
	TopShrinkers     []Hotspot
	TotalBase        int64
	TotalTarget      int64
	TotalDelta       int64
	DeltaPercent     float64
}
