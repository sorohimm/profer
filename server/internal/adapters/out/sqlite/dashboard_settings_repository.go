package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type DashboardSettingsRepository struct {
	db *sql.DB
}

func NewDashboardSettingsRepository(db *sql.DB) *DashboardSettingsRepository {
	return &DashboardSettingsRepository{db: db}
}

var _ out.DashboardSettingsRepository = (*DashboardSettingsRepository)(nil)

func (r *DashboardSettingsRepository) GetByTargetID(
	ctx context.Context,
	targetID string,
) (*entity.DashboardSettings, error) {
	query := `
		SELECT target_id, grid_layouts, chart_settings, selected_metrics, created_at, updated_at
		FROM dashboard_settings
		WHERE target_id = ?
	`

	var settings entity.DashboardSettings
	var gridLayoutsJSON, chartSettingsJSON, selectedMetricsJSON []byte

	err := r.db.QueryRowContext(ctx, query, targetID).Scan(
		&settings.TargetID,
		&gridLayoutsJSON,
		&chartSettingsJSON,
		&selectedMetricsJSON,
		&settings.CreatedAt,
		&settings.UpdatedAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	if len(gridLayoutsJSON) > 0 {
		var layouts entity.GridLayouts
		if err := json.Unmarshal(gridLayoutsJSON, &layouts); err == nil {
			settings.GridLayouts = &layouts
		}
	}

	if len(chartSettingsJSON) > 0 {
		if err := json.Unmarshal(chartSettingsJSON, &settings.ChartSettings); err != nil {
			settings.ChartSettings = make(map[string]entity.ChartSettings)
		}
	}

	if len(selectedMetricsJSON) > 0 {
		if err := json.Unmarshal(selectedMetricsJSON, &settings.SelectedMetrics); err != nil {
			settings.SelectedMetrics = make(map[string]string)
		}
	}

	return &settings, nil
}

func (r *DashboardSettingsRepository) Upsert(
	ctx context.Context,
	settings *entity.DashboardSettings,
) error {
	gridLayoutsJSON, err := json.Marshal(settings.GridLayouts)
	if err != nil {
		return err
	}

	chartSettingsJSON, err := json.Marshal(settings.ChartSettings)
	if err != nil {
		return err
	}

	selectedMetricsJSON, err := json.Marshal(settings.SelectedMetrics)
	if err != nil {
		return err
	}

	query := `
		INSERT INTO dashboard_settings (target_id, grid_layouts, chart_settings, selected_metrics, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (target_id) DO UPDATE SET
			grid_layouts = excluded.grid_layouts,
			chart_settings = excluded.chart_settings,
			selected_metrics = excluded.selected_metrics,
			updated_at = excluded.updated_at
	`

	_, err = r.db.ExecContext(ctx, query,
		settings.TargetID,
		gridLayoutsJSON,
		chartSettingsJSON,
		selectedMetricsJSON,
		settings.CreatedAt,
		settings.UpdatedAt,
	)
	return err
}

func (r *DashboardSettingsRepository) Delete(ctx context.Context, targetID string) error {
	query := `DELETE FROM dashboard_settings WHERE target_id = ?`
	_, err := r.db.ExecContext(ctx, query, targetID)
	return err
}
