package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type TargetRepository struct {
	db *sql.DB
}

func NewTargetRepository(db *sql.DB) *TargetRepository {
	return &TargetRepository{db: db}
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
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`

	_, err = r.db.ExecContext(ctx, query,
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
			VALUES (?, ?, ?, ?, ?, ?)
		`
		_, err = r.db.ExecContext(ctx, statusQuery,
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
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE t.id = ?`
	return r.scanTarget(r.db.QueryRowContext(ctx, query, id))
}

func (r *TargetRepository) GetByURL(ctx context.Context, url string) (*entity.Target, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE json_extract(t.config, '$.url') = ?`
	return r.scanTarget(r.db.QueryRowContext(ctx, query, url))
}

func (r *TargetRepository) List(
	ctx context.Context,
	filter out.TargetListFilter,
) ([]*entity.Target, int64, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE 1=1`
	countQuery := `SELECT COUNT(*) FROM targets t LEFT JOIN target_statuses s ON t.id = s.target_id WHERE 1=1`
	args := make([]any, 0)

	if filter.Archived != nil && *filter.Archived {
		query += ` AND t.archived_at IS NOT NULL`
		countQuery += ` AND t.archived_at IS NOT NULL`
	} else {
		query += ` AND t.archived_at IS NULL`
		countQuery += ` AND t.archived_at IS NULL`
	}

	if filter.ProjectID != "" {
		query += ` AND t.project_id = ?`
		countQuery += ` AND t.project_id = ?`
		args = append(args, filter.ProjectID)
	}

	if filter.Enabled != nil {
		query += ` AND json_extract(t.config, '$.enabled') = ?`
		countQuery += ` AND json_extract(t.config, '$.enabled') = ?`
		args = append(args, boolToInt(*filter.Enabled))
	}

	if filter.Search != "" {
		searchClause := ` AND (
			t.name LIKE ?
			OR json_extract(t.config, '$.url') LIKE ?
			OR EXISTS (
				SELECT 1 FROM json_each(t.labels)
				WHERE json_each.key LIKE ? OR json_each.value LIKE ?
			)
		)`
		query += searchClause
		countQuery += searchClause
		searchArg := "%" + filter.Search + "%"
		args = append(args, searchArg, searchArg, searchArg, searchArg)
	}

	for key, value := range filter.Labels {
		labelClause := ` AND json_extract(t.labels, '$.` + key + `') = ?`
		query += labelClause
		countQuery += labelClause
		args = append(args, value)
	}

	if filter.Status != "" && filter.Status != "all" {
		onlineSeconds := valueobject.OnlineThresholdSeconds()
		switch filter.Status {
		case "online":
			statusClause := fmt.Sprintf(` AND s.last_seen_at > datetime('now', '-%d seconds')`, onlineSeconds)
			query += statusClause
			countQuery += statusClause
		case "offline":
			statusClause := fmt.Sprintf(` AND (s.last_seen_at IS NULL OR s.last_seen_at <= datetime('now', '-%d seconds'))`, onlineSeconds)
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
	if err := r.db.QueryRowContext(ctx, countQuery, countArgs...).Scan(&total); err != nil {
		return nil, 0, err
	}

	query += ` ORDER BY t.created_at DESC`
	if filter.Limit > 0 {
		query += fmt.Sprintf(` LIMIT %d`, filter.Limit)
	}
	if filter.Offset > 0 {
		query += fmt.Sprintf(` OFFSET %d`, filter.Offset)
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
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
		SET project_id = ?, name = ?, labels = ?, config = ?, updated_at = ?
		WHERE id = ?
	`

	_, err = r.db.ExecContext(ctx, query,
		target.ProjectID,
		target.Name,
		labelsJSON,
		configJSON,
		target.UpdatedAt,
		target.ID,
	)

	return err
}

func (r *TargetRepository) Archive(ctx context.Context, id string) error {
	query := `UPDATE targets SET archived_at = CURRENT_TIMESTAMP WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

func (r *TargetRepository) Unarchive(ctx context.Context, id string) error {
	query := `UPDATE targets SET archived_at = NULL WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

func (r *TargetRepository) GetEnabled(ctx context.Context) ([]*entity.Target, error) {
	query := `SELECT ` + targetSelectColumns + ` ` + targetFromClause + ` WHERE json_extract(t.config, '$.enabled') = 1 AND t.archived_at IS NULL`

	rows, err := r.db.QueryContext(ctx, query)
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

func (_ *TargetRepository) scanTarget(row *sql.Row) (*entity.Target, error) {
	var target entity.Target
	var status entity.TargetStatus
	var labelsJSON []byte
	var configJSON []byte
	var archivedAt sql.NullTime
	var lockedUntil, nextScrapeAt, lastScrapeAt, lastSeenAt sql.NullTime
	var lockedBy, lastError sql.NullString

	err := row.Scan(
		&target.ID,
		&target.ProjectID,
		&target.Name,
		&labelsJSON,
		&configJSON,
		&target.CreatedAt,
		&target.UpdatedAt,
		&archivedAt,
		&lockedUntil,
		&lockedBy,
		&nextScrapeAt,
		&lastScrapeAt,
		&lastError,
		&lastSeenAt,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, entity.ErrTargetNotFound
	}
	if err != nil {
		return nil, err
	}

	if archivedAt.Valid {
		target.ArchivedAt = &archivedAt.Time
	}

	if err := json.Unmarshal(labelsJSON, &target.Labels); err != nil {
		target.Labels = make(map[string]string)
	}

	if err := json.Unmarshal(configJSON, &target.Config); err != nil {
		target.Config = entity.DefaultTargetConfig()
	}

	status.TargetID = target.ID
	if lockedUntil.Valid {
		status.LockedUntil = &lockedUntil.Time
	}
	if lockedBy.Valid {
		status.LockedBy = lockedBy.String
	}
	if nextScrapeAt.Valid {
		status.NextScrapeAt = nextScrapeAt.Time
	} else {
		status.NextScrapeAt = time.Now()
	}
	if lastScrapeAt.Valid {
		status.LastScrapeAt = &lastScrapeAt.Time
	}
	if lastSeenAt.Valid {
		status.LastSeenAt = &lastSeenAt.Time
	}
	if lastError.Valid {
		status.LastError = lastError.String
	}
	target.Status = &status

	return &target, nil
}

func (r *TargetRepository) scanTargetFromRows(rows *sql.Rows) (*entity.Target, error) {
	var target entity.Target
	var status entity.TargetStatus
	var labelsJSON []byte
	var configJSON []byte
	var archivedAt sql.NullTime
	var lockedUntil, nextScrapeAt, lastScrapeAt, lastSeenAt sql.NullTime
	var lockedBy, lastError sql.NullString

	err := rows.Scan(
		&target.ID,
		&target.ProjectID,
		&target.Name,
		&labelsJSON,
		&configJSON,
		&target.CreatedAt,
		&target.UpdatedAt,
		&archivedAt,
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

	if archivedAt.Valid {
		target.ArchivedAt = &archivedAt.Time
	}

	if err := json.Unmarshal(labelsJSON, &target.Labels); err != nil {
		target.Labels = make(map[string]string)
	}

	if err := json.Unmarshal(configJSON, &target.Config); err != nil {
		target.Config = entity.DefaultTargetConfig()
	}

	status.TargetID = target.ID
	if lockedUntil.Valid {
		status.LockedUntil = &lockedUntil.Time
	}
	if lockedBy.Valid {
		status.LockedBy = lockedBy.String
	}
	if nextScrapeAt.Valid {
		status.NextScrapeAt = nextScrapeAt.Time
	} else {
		status.NextScrapeAt = time.Now()
	}
	if lastScrapeAt.Valid {
		status.LastScrapeAt = &lastScrapeAt.Time
	}
	if lastSeenAt.Valid {
		status.LastSeenAt = &lastSeenAt.Time
	}
	if lastError.Valid {
		status.LastError = lastError.String
	}
	target.Status = &status

	return &target, nil
}

func (r *TargetRepository) AcquireForScrape(
	ctx context.Context,
	workerID string,
	lockDuration time.Duration,
) (*entity.Target, error) {
	now := time.Now()
	lockedUntil := now.Add(lockDuration)

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin transaction: %w", err)
	}
	defer tx.Rollback() //nolint:errcheck

	selectQuery := `
		SELECT s.target_id FROM target_statuses s
		INNER JOIN targets t ON s.target_id = t.id
		WHERE json_extract(t.config, '$.enabled') = 1
		  AND json_extract(t.config, '$.mode') = 'pull'
		  AND t.archived_at IS NULL
		  AND (s.next_scrape_at IS NULL OR s.next_scrape_at <= ?)
		  AND (s.locked_until IS NULL OR s.locked_until < ?)
		ORDER BY s.next_scrape_at ASC
		LIMIT 1
	`

	var targetID string
	err = tx.QueryRowContext(ctx, selectQuery, now, now).Scan(&targetID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("select target: %w", err)
	}

	updateQuery := `
		UPDATE target_statuses
		SET locked_until = ?, locked_by = ?
		WHERE target_id = ?
	`
	_, err = tx.ExecContext(ctx, updateQuery, lockedUntil, workerID, targetID)
	if err != nil {
		return nil, fmt.Errorf("lock target: %w", err)
	}

	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit transaction: %w", err)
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
		err := r.db.QueryRowContext(ctx, `SELECT config FROM targets WHERE id = ?`, targetID).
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
		    last_scrape_at = ?,
		    last_error = ?,
		    next_scrape_at = ?
		WHERE target_id = ?
	`

	_, err := r.db.ExecContext(ctx, query, now, lastError, nextScrapeAt, targetID)
	return err
}

func (r *TargetRepository) ReleaseAllLocks(ctx context.Context, workerID string) error {
	query := `
		UPDATE target_statuses
		SET locked_until = NULL, locked_by = ''
		WHERE locked_by = ?
	`
	_, err := r.db.ExecContext(ctx, query, workerID)
	return err
}

func (r *TargetRepository) UpdateLastSeen(ctx context.Context, targetID string) error {
	query := `
		INSERT INTO target_statuses (target_id, last_seen_at)
		VALUES (?, datetime('now'))
		ON CONFLICT (target_id) DO UPDATE SET last_seen_at = datetime('now')
	`
	_, err := r.db.ExecContext(ctx, query, targetID)
	return err
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func (r *TargetRepository) GetDistinctNames(
	ctx context.Context,
	prefix, projectID string,
	limit int,
) ([]string, error) {
	query := `SELECT DISTINCT name FROM targets WHERE archived_at IS NULL`
	args := make([]any, 0)

	if projectID != "" {
		query += ` AND project_id = ?`
		args = append(args, projectID)
	}

	if prefix != "" {
		query += ` AND name LIKE ?`
		args = append(args, prefix+"%")
	}

	query += ` ORDER BY name`
	if limit > 0 {
		query += ` LIMIT ?`
		args = append(args, limit)
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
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
		SELECT DISTINCT j.key FROM targets, json_each(labels) AS j
		WHERE archived_at IS NULL`

	args := make([]any, 0)

	if projectID != "" {
		query += ` AND project_id = ?`
		args = append(args, projectID)
	}

	if prefix != "" {
		query += ` AND j.key LIKE ?`
		args = append(args, prefix+"%")
	}

	query += ` ORDER BY j.key`
	if limit > 0 {
		query += ` LIMIT ?`
		args = append(args, limit)
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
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
		SELECT DISTINCT json_extract(labels, '$.' || ?) AS v FROM targets
		WHERE archived_at IS NULL AND json_extract(labels, '$.' || ?) IS NOT NULL`

	args := []any{key, key}

	if projectID != "" {
		query += ` AND project_id = ?`
		args = append(args, projectID)
	}

	if prefix != "" {
		query += ` AND json_extract(labels, '$.' || ?) LIKE ?`
		args = append(args, key, prefix+"%")
	}

	query += ` ORDER BY v`
	if limit > 0 {
		query += ` LIMIT ?`
		args = append(args, limit)
	}

	rows, err := r.db.QueryContext(ctx, query, args...)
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
