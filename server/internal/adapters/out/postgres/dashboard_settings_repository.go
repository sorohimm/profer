package postgres

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type DashboardSettingsRepository struct {
	pool *pgxpool.Pool
}

func NewDashboardSettingsRepository(pool *pgxpool.Pool) *DashboardSettingsRepository {
	return &DashboardSettingsRepository{pool: pool}
}

var _ out.DashboardSettingsRepository = (*DashboardSettingsRepository)(nil)

func (r *DashboardSettingsRepository) GetByTargetID(
	ctx context.Context,
	targetID string,
) (*entity.DashboardSettings, error) {
	query := `
		SELECT target_id, grid_layouts, chart_settings, selected_metrics, created_at, updated_at
		FROM dashboard_settings
		WHERE target_id = $1
	`

	var settings entity.DashboardSettings
	var gridLayouts, chartSettings, selectedMetrics []byte

	err := r.pool.QueryRow(ctx, query, targetID).Scan(
		&settings.TargetID,
		&gridLayouts,
		&chartSettings,
		&selectedMetrics,
		&settings.CreatedAt,
		&settings.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	if len(gridLayouts) > 0 {
		var layouts entity.GridLayouts
		if err := json.Unmarshal(gridLayouts, &layouts); err == nil {
			settings.GridLayouts = &layouts
		}
	}

	if len(chartSettings) > 0 {
		if err := json.Unmarshal(chartSettings, &settings.ChartSettings); err != nil {
			settings.ChartSettings = make(map[string]entity.ChartSettings)
		}
	}

	if len(selectedMetrics) > 0 {
		if err := json.Unmarshal(selectedMetrics, &settings.SelectedMetrics); err != nil {
			settings.SelectedMetrics = make(map[string]string)
		}
	}

	return &settings, nil
}

func (r *DashboardSettingsRepository) Upsert(
	ctx context.Context,
	settings *entity.DashboardSettings,
) error {
	query := `
		INSERT INTO dashboard_settings (target_id, grid_layouts, chart_settings, selected_metrics, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		ON CONFLICT (target_id) DO UPDATE SET
			grid_layouts = EXCLUDED.grid_layouts,
			chart_settings = EXCLUDED.chart_settings,
			selected_metrics = EXCLUDED.selected_metrics,
			updated_at = EXCLUDED.updated_at
	`

	_, err := r.pool.Exec(ctx, query,
		settings.TargetID,
		settings.GridLayouts,
		settings.ChartSettings,
		settings.SelectedMetrics,
		settings.CreatedAt,
		settings.UpdatedAt,
	)
	return err
}

func (r *DashboardSettingsRepository) Delete(ctx context.Context, targetID string) error {
	query := `DELETE FROM dashboard_settings WHERE target_id = $1`
	_, err := r.pool.Exec(ctx, query, targetID)
	return err
}
