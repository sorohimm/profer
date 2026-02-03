package out

import (
	"context"
	"encoding/json"
	"time"
)

type TargetStatus int

const (
	StatusUnknown TargetStatus = iota
	StatusOnline
	StatusStale
	StatusOffline
)

func (s TargetStatus) String() string {
	switch s {
	case StatusOnline:
		return "online"
	case StatusStale:
		return "stale"
	case StatusOffline:
		return "offline"
	default:
		return "unknown"
	}
}

type TargetStatusData struct {
	LastSeen time.Time    `json:"t"`
	ID       string       `json:"id"`
	Error    string       `json:"e,omitempty"`
	WorkerID string       `json:"w,omitempty"`
	Status   TargetStatus `json:"s"`
	Latency  int64        `json:"l"`
}

func (d *TargetStatusData) MarshalJSON() ([]byte, error) {
	type compact struct {
		ID      string `json:"id"`
		Time    string `json:"t"`
		Error   string `json:"e,omitempty"`
		Status  int    `json:"s"`
		Latency int64  `json:"l"`
	}
	return json.Marshal(compact{
		ID:      d.ID,
		Status:  int(d.Status),
		Time:    d.LastSeen.Format(time.RFC3339),
		Latency: d.Latency,
		Error:   d.Error,
	})
}

func (d *TargetStatusData) UnmarshalJSON(data []byte) error {
	type compact struct {
		ID      string `json:"id"`
		Time    string `json:"t"`
		Error   string `json:"e,omitempty"`
		Worker  string `json:"w,omitempty"`
		Status  int    `json:"s"`
		Latency int64  `json:"l"`
	}
	var c compact
	if err := json.Unmarshal(data, &c); err != nil {
		return err
	}
	d.ID = c.ID
	d.Status = TargetStatus(c.Status)
	d.Latency = c.Latency
	d.Error = c.Error
	d.WorkerID = c.Worker

	if c.Time != "" {
		t, err := time.Parse(time.RFC3339, c.Time)
		if err != nil {
			return err
		}
		d.LastSeen = t
	}
	return nil
}

type StatusEvent struct {
	Type string           `json:"type"`
	Data TargetStatusData `json:"data"`
}

type Subscription interface {
	Events() <-chan StatusEvent
	Close()
}

type StatusStore interface {
	SetStatus(ctx context.Context, data TargetStatusData) error
	GetStatus(ctx context.Context, targetID string) (*TargetStatusData, error)
	DeleteStatus(ctx context.Context, targetID string) error
	Subscribe(ctx context.Context) (Subscription, error)
	Close() error
}
