package postgres

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type TargetRepository struct {
	pool *pgxpool.Pool
}

func NewTargetRepository(pool *pgxpool.Pool) *TargetRepository {
	return &TargetRepository{pool: pool}
}

var _ out.TargetRepository = (*TargetRepository)(nil)

const targetSelectColumns = `t.id, t.project_id, t.name, t.labels, t.config, t.created_at, t.updated_at, t.archived_at,
	s.locked_until, s.locked_by, s.next_scrape_at, s.last_scrape_at, s.last_error, s.last_seen_at`

const targetFromClause = `FROM targets t LEFT JOIN target_statuses s ON t.id = s.target_id`

func (r *TargetRepository) Create(ctx context.Context, target *entity.Target) error {
	labelsJSON, err := json.Marshal(target.Labels)
	if err != nil {
		return err
	}

	configJSON, err := json.Marshal(target.Config)
	if err != nil {
		return err
	}

	query := `
		INSERT INTO targets (id, project_id, name, labels, config, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`

	_, err = r.pool.Exec(ctx, query,
		target.ID,
		target.ProjectID,
		target.Name,
		labelsJSON,
		configJSON,
		target.CreatedAt,
		target.UpdatedAt,
	)
	if err != nil {
		return err
	}

	if target.Status != nil {
		statusQuery := `
			INSERT INTO target_statuses (target_id, locked_until, locked_by, next_scrape_at, last_scrape_at, last_error)
			VALUES ($1, $2, $3, $4, $5, $6)
		`
		_, err = r.pool.Exec(ctx, statusQuery,
			target.ID,
			target.Status.LockedUntil,
			target.Status.LockedBy,
			target.Status.NextScrapeAt,
			target.Status.LastScrapeAt,
			target.Status.LastError,
		)
	}

	return err
}

func (r *TargetRepository) GetByID(ctx context.Context, id string) (*entity.Target, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE t.id = $1`
	return r.scanTarget(r.pool.QueryRow(ctx, query, id))
}

func (r *TargetRepository) GetByURL(ctx context.Context, url string) (*entity.Target, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE t.config->>'url' = $1`
	return r.scanTarget(r.pool.QueryRow(ctx, query, url))
}

func (r *TargetRepository) List(
	ctx context.Context,
	filter out.TargetListFilter,
) ([]*entity.Target, int64, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE 1=1`
	countQuery := `SELECT COUNT(*) FROM targets t LEFT JOIN target_statuses s ON t.id = s.target_id WHERE 1=1`
	args := make([]any, 0)
	argIndex := 1

	if filter.Archived != nil && *filter.Archived {
		query += ` AND t.archived_at IS NOT NULL`
		countQuery += ` AND t.archived_at IS NOT NULL`
	} else {
		query += ` AND t.archived_at IS NULL`
		countQuery += ` AND t.archived_at IS NULL`
	}

	if filter.ProjectID != "" {
		query += fmt.Sprintf(` AND t.project_id = $%d`, argIndex)
		countQuery += fmt.Sprintf(` AND t.project_id = $%d`, argIndex)
		args = append(args, filter.ProjectID)
		argIndex++
	}

	if filter.Enabled != nil {
		query += fmt.Sprintf(` AND (t.config->>'enabled')::boolean = $%d`, argIndex)
		countQuery += fmt.Sprintf(` AND (t.config->>'enabled')::boolean = $%d`, argIndex)
		args = append(args, *filter.Enabled)
		argIndex++
	}

	if filter.Search != "" {
		searchClause := fmt.Sprintf(` AND (
			t.name ILIKE $%d
			OR t.config->>'url' ILIKE $%d
			OR EXISTS (
				SELECT 1 FROM jsonb_each_text(t.labels) AS l(k, v)
				WHERE l.k ILIKE $%d OR l.v ILIKE $%d
			)
		)`, argIndex, argIndex, argIndex, argIndex)
		query += searchClause
		countQuery += searchClause
		args = append(args, "%"+filter.Search+"%")
		argIndex++
	}

	if len(filter.Labels) > 0 {
		labelsJSON, _ := json.Marshal(filter.Labels)
		labelClause := fmt.Sprintf(` AND t.labels @> $%d::jsonb`, argIndex)
		query += labelClause
		countQuery += labelClause
		args = append(args, string(labelsJSON))
		argIndex++
	}

	if filter.Status != "" && filter.Status != "all" {
		onlineSeconds := valueobject.OnlineThresholdSeconds()
		switch filter.Status {
		case "online":
			statusClause := fmt.Sprintf(` AND s.last_seen_at > NOW() - INTERVAL '%d seconds'`, onlineSeconds)
			query += statusClause
			countQuery += statusClause
		case "offline":
			statusClause := fmt.Sprintf(` AND (s.last_seen_at IS NULL OR s.last_seen_at <= NOW() - INTERVAL '%d seconds')`, onlineSeconds)
			query += statusClause
			countQuery += statusClause
		}
	}

	if filter.HasProfiles != nil && *filter.HasProfiles {
		hasProfilesClause := ` AND EXISTS (SELECT 1 FROM profiles p WHERE p.target_id = t.id)`
		query += hasProfilesClause
		countQuery += hasProfilesClause
	}

	var total int64
	countArgs := make([]any, len(args))
	copy(countArgs, args)
	if err := r.pool.QueryRow(ctx, countQuery, countArgs...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query += ` ORDER BY t.created_at DESC`
	if filter.Limit > 0 {
		query += fmt.Sprintf(` LIMIT $%d`, argIndex)
		args = append(args, filter.Limit)
		argIndex++
	}
	if filter.Offset > 0 {
		query += fmt.Sprintf(` OFFSET $%d`, argIndex)
		args = append(args, filter.Offset)
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	targets := make([]*entity.Target, 0)
	for rows.Next() {
		target, err := r.scanTargetFromRows(rows)
		if err != nil {
			return nil, 0, err
		}
		targets = append(targets, target)
	}

	return targets, total, rows.Err()
}

func (r *TargetRepository) Update(ctx context.Context, target *entity.Target) error {
	labelsJSON, err := json.Marshal(target.Labels)
	if err != nil {
		return err
	}

	configJSON, err := json.Marshal(target.Config)
	if err != nil {
		return err
	}

	query := `
		UPDATE targets
		SET name = $3, labels = $4, config = $5, updated_at = $6
		WHERE id = $1
	`

	_, err = r.pool.Exec(ctx, query,
		target.ID,
		target.Name,
		labelsJSON,
		configJSON,
		target.UpdatedAt,
	)

	return err
}

func (r *TargetRepository) Archive(ctx context.Context, id string) error {
	query := `UPDATE targets SET archived_at = NOW() WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id)
	return err
}

func (r *TargetRepository) Unarchive(ctx context.Context, id string) error {
	query := `UPDATE targets SET archived_at = NULL WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id)
	return err
}

func (r *TargetRepository) GetEnabled(ctx context.Context) ([]*entity.Target, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE (t.config->>'enabled')::boolean = true AND t.archived_at IS NULL`

	rows, err := r.pool.Query(ctx, query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	targets := make([]*entity.Target, 0)
	for rows.Next() {
		target, err := r.scanTargetFromRows(rows)
		if err != nil {
			return nil, err
		}
		targets = append(targets, target)
	}

	return targets, rows.Err()
}

func (r *TargetRepository) AcquireForScrape(
	ctx context.Context,
	workerID string,
	lockDuration time.Duration,
) (*entity.Target, error) {
	now := time.Now()
	lockedUntil := now.Add(lockDuration)

	query := `
		UPDATE target_statuses
		SET locked_until = $1, locked_by = $2
		WHERE target_id = (
			SELECT s.target_id FROM target_statuses s
			INNER JOIN targets t ON s.target_id = t.id
			WHERE (t.config->>'enabled')::boolean = true
			  AND t.config->>'mode' = 'pull'
			  AND t.archived_at IS NULL
			  AND (s.next_scrape_at IS NULL OR s.next_scrape_at <= $3)
			  AND (s.locked_until IS NULL OR s.locked_until < $3)
			ORDER BY s.next_scrape_at ASC NULLS FIRST
			FOR UPDATE OF s SKIP LOCKED
			LIMIT 1
		)
		RETURNING target_id
	`

	var targetID string
	err := r.pool.QueryRow(ctx, query, lockedUntil, workerID, now).Scan(&targetID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}

	return r.GetByID(ctx, targetID)
}

func (r *TargetRepository) ReleaseLock(
	ctx context.Context,
	targetID string,
	lastError string,
	nextScrapeAt time.Time,
) error {
	now := time.Now()

	if nextScrapeAt.IsZero() {
		var configJSON []byte
		err := r.pool.QueryRow(ctx, `SELECT config FROM targets WHERE id = $1`, targetID).
			Scan(&configJSON)
		if err != nil {
			return fmt.Errorf("get config: %w", err)
		}
		var cfg entity.TargetConfig
		if err := json.Unmarshal(configJSON, &cfg); err != nil {
			return fmt.Errorf("parse config: %w", err)
		}
		interval := entity.DefaultProfileInterval
		for _, ps := range cfg.Profiles {
			if ps.Enabled && ps.IntervalNs > 0 {
				d := time.Duration(ps.IntervalNs)
				if d < interval {
					interval = d
				}
			}
		}
		nextScrapeAt = now.Add(interval)
	}

	query := `
		UPDATE target_statuses
		SET locked_until = NULL,
		    locked_by = '',
		    last_scrape_at = $2,
		    last_error = $3,
		    next_scrape_at = $4
		WHERE target_id = $1
	`

	_, err := r.pool.Exec(ctx, query, targetID, now, lastError, nextScrapeAt)
	return err
}

func (r *TargetRepository) ReleaseAllLocks(ctx context.Context, workerID string) error {
	query := `
		UPDATE target_statuses
		SET locked_until = NULL, locked_by = ''
		WHERE locked_by = $1
	`
	_, err := r.pool.Exec(ctx, query, workerID)
	return err
}

func (r *TargetRepository) UpdateLastSeen(ctx context.Context, targetID string) error {
	query := `
		INSERT INTO target_statuses (target_id, last_seen_at)
		VALUES ($1, NOW())
		ON CONFLICT (target_id) DO UPDATE SET last_seen_at = NOW()
	`
	_, err := r.pool.Exec(ctx, query, targetID)
	return err
}

func (_ *TargetRepository) scanTarget(row pgx.Row) (*entity.Target, error) {
	var target entity.Target
	var status entity.TargetStatus
	var labelsJSON []byte
	var configJSON []byte
	var lockedUntil, lastScrapeAt, lastSeenAt *time.Time
	var lockedBy, lastError *string
	var nextScrapeAt *time.Time

	err := row.Scan(
		&target.ID,
		&target.ProjectID,
		&target.Name,
		&labelsJSON,
		&configJSON,
		&target.CreatedAt,
		&target.UpdatedAt,
		&target.ArchivedAt,
		&lockedUntil,
		&lockedBy,
		&nextScrapeAt,
		&lastScrapeAt,
		&lastError,
		&lastSeenAt,
	)
	if err != nil {
		return nil, err
	}

	if err := json.Unmarshal(labelsJSON, &target.Labels); err != nil {
		target.Labels = make(map[string]string)
	}

	if err := json.Unmarshal(configJSON, &target.Config); err != nil {
		target.Config = entity.DefaultTargetConfig()
	}

	status.TargetID = target.ID
	status.LockedUntil = lockedUntil
	status.LastScrapeAt = lastScrapeAt
	status.LastSeenAt = lastSeenAt
	if lockedBy != nil {
		status.LockedBy = *lockedBy
	}
	if lastError != nil {
		status.LastError = *lastError
	}
	if nextScrapeAt != nil {
		status.NextScrapeAt = *nextScrapeAt
	}
	target.Status = &status

	return &target, nil
}

func (*TargetRepository) scanTargetFromRows(rows pgx.Rows) (*entity.Target, error) {
	var target entity.Target
	var status entity.TargetStatus
	var labelsJSON []byte
	var configJSON []byte
	var lockedUntil, lastScrapeAt, lastSeenAt *time.Time
	var lockedBy, lastError *string
	var nextScrapeAt *time.Time

	err := rows.Scan(
		&target.ID,
		&target.ProjectID,
		&target.Name,
		&labelsJSON,
		&configJSON,
		&target.CreatedAt,
		&target.UpdatedAt,
		&target.ArchivedAt,
		&lockedUntil,
		&lockedBy,
		&nextScrapeAt,
		&lastScrapeAt,
		&lastError,
		&lastSeenAt,
	)
	if err != nil {
		return nil, err
	}

	if err := json.Unmarshal(labelsJSON, &target.Labels); err != nil {
		target.Labels = make(map[string]string)
	}

	if err := json.Unmarshal(configJSON, &target.Config); err != nil {
		target.Config = entity.DefaultTargetConfig()
	}

	status.TargetID = target.ID
	status.LockedUntil = lockedUntil
	status.LastScrapeAt = lastScrapeAt
	status.LastSeenAt = lastSeenAt
	if lockedBy != nil {
		status.LockedBy = *lockedBy
	}
	if lastError != nil {
		status.LastError = *lastError
	}
	if nextScrapeAt != nil {
		status.NextScrapeAt = *nextScrapeAt
	}
	target.Status = &status

	return &target, nil
}

func (r *TargetRepository) GetDistinctNames(
	ctx context.Context,
	prefix, projectID string,
	limit int,
) ([]string, error) {
	query := `SELECT DISTINCT name FROM targets WHERE archived_at IS NULL`
	args := make([]any, 0)
	argIndex := 1

	if projectID != "" {
		query += fmt.Sprintf(` AND project_id = $%d`, argIndex)
		args = append(args, projectID)
		argIndex++
	}

	if prefix != "" {
		query += fmt.Sprintf(` AND name ILIKE $%d`, argIndex)
		args = append(args, prefix+"%")
		argIndex++
	}

	query += ` ORDER BY name`
	if limit > 0 {
		query += fmt.Sprintf(` LIMIT $%d`, argIndex)
		args = append(args, limit)
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		names = append(names, name)
	}

	return names, rows.Err()
}

func (r *TargetRepository) GetDistinctLabelKeys(
	ctx context.Context,
	prefix, projectID string,
	limit int,
) ([]string, error) {
	query := `
		SELECT DISTINCT k FROM (
			SELECT jsonb_object_keys(labels) AS k FROM targets
			WHERE archived_at IS NULL`

	args := make([]any, 0)
	argIndex := 1

	if projectID != "" {
		query += fmt.Sprintf(` AND project_id = $%d`, argIndex)
		args = append(args, projectID)
		argIndex++
	}

	query += `) sub WHERE 1=1`

	if prefix != "" {
		query += fmt.Sprintf(` AND k ILIKE $%d`, argIndex)
		args = append(args, prefix+"%")
		argIndex++
	}

	query += ` ORDER BY k`
	if limit > 0 {
		query += fmt.Sprintf(` LIMIT $%d`, argIndex)
		args = append(args, limit)
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var keys []string
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}

	return keys, rows.Err()
}

func (r *TargetRepository) GetDistinctLabelValues(
	ctx context.Context,
	key, prefix, projectID string,
	limit int,
) ([]string, error) {
	query := `
		SELECT DISTINCT labels->>$1 AS v FROM targets
		WHERE archived_at IS NULL AND labels ? $1`

	args := []any{key}
	argIndex := 2

	if projectID != "" {
		query += fmt.Sprintf(` AND project_id = $%d`, argIndex)
		args = append(args, projectID)
		argIndex++
	}

	if prefix != "" {
		query += fmt.Sprintf(` AND labels->>$1 ILIKE $%d`, argIndex)
		args = append(args, prefix+"%")
		argIndex++
	}

	query += ` ORDER BY v`
	if limit > 0 {
		query += fmt.Sprintf(` LIMIT $%d`, argIndex)
		args = append(args, limit)
	}

	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var values []string
	for rows.Next() {
		var value *string
		if err := rows.Scan(&value); err != nil {
			return nil, err
		}
		if value != nil {
			values = append(values, *value)
		}
	}

	return values, rows.Err()
}
