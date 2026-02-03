package entity

import (
	"errors"
	"time"
)

var (
	ErrInvalidDashboardTargetID = errors.New("dashboard settings: targetId is required")
)

type ChartSettings struct {
	ShowGaps     bool    `json:"showGaps"`
	ShowArea     bool    `json:"showArea"`
	GapThreshold float64 `json:"gapThreshold"`
}

func DefaultChartSettings() ChartSettings {
	return ChartSettings{
		ShowGaps:     true,
		ShowArea:     true,
		GapThreshold: 1.5,
	}
}

type GridLayoutItem struct {
	I    string `json:"i"`
	X    int    `json:"x"`
	Y    int    `json:"y"`
	W    int    `json:"w"`
	H    int    `json:"h"`
	MinW int    `json:"minW"`
	MinH int    `json:"minH"`
}

type GridLayouts struct {
	Lg []GridLayoutItem `json:"lg"`
	Md []GridLayoutItem `json:"md"`
	Sm []GridLayoutItem `json:"sm"`
	Xs []GridLayoutItem `json:"xs"`
}

type DashboardSettings struct {
	CreatedAt       time.Time                `json:"createdAt"`
	UpdatedAt       time.Time                `json:"updatedAt"`
	GridLayouts     *GridLayouts             `json:"gridLayouts,omitempty"`
	ChartSettings   map[string]ChartSettings `json:"chartSettings,omitempty"`
	SelectedMetrics map[string]string        `json:"selectedMetrics,omitempty"`
	TargetID        string                   `json:"targetId"`
}

func NewDashboardSettings(targetID string) *DashboardSettings {
	now := time.Now()
	return &DashboardSettings{
		TargetID:        targetID,
		ChartSettings:   make(map[string]ChartSettings),
		SelectedMetrics: make(map[string]string),
		CreatedAt:       now,
		UpdatedAt:       now,
	}
}

func (d *DashboardSettings) GetChartSettings(chartType string) ChartSettings {
	if d.ChartSettings == nil {
		return DefaultChartSettings()
	}
	if settings, ok := d.ChartSettings[chartType]; ok {
		return settings
	}
	return DefaultChartSettings()
}

func (d *DashboardSettings) SetChartSettings(chartType string, settings ChartSettings) {
	if d.ChartSettings == nil {
		d.ChartSettings = make(map[string]ChartSettings)
	}
	d.ChartSettings[chartType] = settings
	d.UpdatedAt = time.Now()
}

func (d *DashboardSettings) GetSelectedMetric(chartType string) string {
	if d.SelectedMetrics == nil {
		return ""
	}
	return d.SelectedMetrics[chartType]
}

func (d *DashboardSettings) SetSelectedMetric(chartType, metric string) {
	if d.SelectedMetrics == nil {
		d.SelectedMetrics = make(map[string]string)
	}
	d.SelectedMetrics[chartType] = metric
	d.UpdatedAt = time.Now()
}

func (d *DashboardSettings) Validate() error {
	if d.TargetID == "" {
		return ErrInvalidDashboardTargetID
	}
	return nil
}
