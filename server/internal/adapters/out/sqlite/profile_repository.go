package sqlite

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type ProfileRepository struct {
	db *sql.DB
}

func NewProfileRepository(db *sql.DB) *ProfileRepository {
	return &ProfileRepository{db: db}
}

var _ out.ProfileRepository = (*ProfileRepository)(nil)

func (r *ProfileRepository) Create(ctx context.Context, profile *entity.Profile) error {
	metadataJSON, err := json.Marshal(profile.Metadata)
	if err != nil {
		return err
	}

	sampleValuesJSON, err := json.Marshal(profile.SampleValues)
	if err != nil {
		return err
	}

	query := `
		INSERT INTO profiles (id, target_id, profile_type, storage_path, size_bytes, duration_ns, collected_at, metadata, total_value, unit, sample_values)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`

	_, err = r.db.ExecContext(ctx, query,
		profile.ID,
		profile.TargetID,
		string(profile.Type),
		profile.StoragePath,
		profile.Size,
		profile.Duration.Nanoseconds(),
		profile.CollectedAt.UTC(),
		metadataJSON,
		profile.TotalValue,
		profile.Unit,
		sampleValuesJSON,
	)

	return err
}

func (r *ProfileRepository) GetByID(ctx context.Context, id string) (*entity.Profile, error) {
	query := `
		SELECT id, target_id, profile_type, storage_path, size_bytes, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE id = ?
	`

	return r.scanProfile(r.db.QueryRowContext(ctx, query, id))
}

func (r *ProfileRepository) List(
	ctx context.Context,
	filter out.ProfileListFilter,
) (*out.ProfileListResult, error) {
	baseWhere := "1=1"
	baseArgs := make([]any, 0)

	if filter.TargetID != "" {
		baseWhere += " AND target_id = ?"
		baseArgs = append(baseArgs, filter.TargetID)
	}

	if len(filter.ProfileTypes) > 0 {
		placeholders := make([]string, len(filter.ProfileTypes))
		for i, pt := range filter.ProfileTypes {
			placeholders[i] = "?"
			baseArgs = append(baseArgs, string(pt))
		}
		baseWhere += " AND profile_type IN (" + strings.Join(placeholders, ",") + ")"
	}

	timeWhere := ""
	timeArgs := make([]any, 0)

	if len(filter.Intervals) > 0 {
		intervalClauses := make([]string, len(filter.Intervals))
		for i, interval := range filter.Intervals {
			intervalClauses[i] = "(collected_at >= ? AND collected_at <= ?)"
			timeArgs = append(timeArgs, interval.StartTime.UTC(), interval.EndTime.UTC())
		}
		timeWhere = " AND (" + strings.Join(intervalClauses, " OR ") + ")"
	} else {
		if filter.StartTime != nil {
			timeWhere += " AND collected_at >= ?"
			timeArgs = append(timeArgs, filter.StartTime.UTC())
		}
		if filter.EndTime != nil {
			timeWhere += " AND collected_at <= ?"
			timeArgs = append(timeArgs, filter.EndTime.UTC())
		}
	}

	allArgs := append(baseArgs, timeArgs...)

	countQuery := "SELECT COUNT(*) FROM profiles WHERE " + baseWhere + timeWhere
	var total int64
	if err := r.db.QueryRowContext(ctx, countQuery, allArgs...).Scan(&total); err != nil {
		return nil, err
	}

	intervalCounts := make(map[string]int64)
	if len(filter.Intervals) > 0 {
		for _, interval := range filter.Intervals {
			countQ := "SELECT COUNT(*) FROM profiles WHERE " + baseWhere + " AND collected_at >= ? AND collected_at <= ?"
			countArgs := append(baseArgs, interval.StartTime.UTC(), interval.EndTime.UTC())
			var count int64
			if err := r.db.QueryRowContext(ctx, countQ, countArgs...).Scan(&count); err != nil {
				return nil, err
			}
			intervalCounts[interval.ID] = count
		}
	}

	query := `
		SELECT id, target_id, profile_type, storage_path, size_bytes, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE ` + baseWhere + timeWhere + `
		ORDER BY collected_at DESC`

	if filter.Limit > 0 {
		query += fmt.Sprintf(" LIMIT %d", filter.Limit)
	}
	if filter.Offset > 0 {
		query += fmt.Sprintf(" OFFSET %d", filter.Offset)
	}

	rows, err := r.db.QueryContext(ctx, query, allArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	profiles := make([]*entity.Profile, 0)
	for rows.Next() {
		profile, err := r.scanProfileFromRows(rows)
		if err != nil {
			return nil, err
		}
		profiles = append(profiles, profile)
	}

	if err := rows.Err(); err != nil {
		return nil, err
	}

	return &out.ProfileListResult{
		Profiles:       profiles,
		Total:          total,
		IntervalCounts: intervalCounts,
	}, nil
}

func (r *ProfileRepository) Delete(ctx context.Context, id string) error {
	query := `DELETE FROM profiles WHERE id = ?`
	_, err := r.db.ExecContext(ctx, query, id)
	return err
}

func (r *ProfileRepository) DeleteByTargetID(ctx context.Context, targetID string) error {
	query := `DELETE FROM profiles WHERE target_id = ?`
	_, err := r.db.ExecContext(ctx, query, targetID)
	return err
}

func (r *ProfileRepository) GetLatestByTarget(
	ctx context.Context,
	targetID string,
	profileType valueobject.ProfileType,
) (*entity.Profile, error) {
	query := `
		SELECT id, target_id, profile_type, storage_path, size_bytes, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE target_id = ? AND profile_type = ?
		ORDER BY collected_at DESC
		LIMIT 1
	`

	return r.scanProfile(r.db.QueryRowContext(ctx, query, targetID, string(profileType)))
}

func (r *ProfileRepository) CleanupOldProfiles(
	ctx context.Context,
	before time.Time,
) (int64, error) {
	query := `DELETE FROM profiles WHERE collected_at < ?`
	result, err := r.db.ExecContext(ctx, query, before.UTC())
	if err != nil {
		return 0, err
	}
	return result.RowsAffected()
}

func (r *ProfileRepository) scanProfile(row *sql.Row) (*entity.Profile, error) {
	var profile entity.Profile
	var profileType string
	var durationNs int64
	var metadataJSON []byte
	var sampleValuesJSON []byte

	err := row.Scan(
		&profile.ID,
		&profile.TargetID,
		&profileType,
		&profile.StoragePath,
		&profile.Size,
		&durationNs,
		&profile.CollectedAt,
		&metadataJSON,
		&profile.TotalValue,
		&profile.Unit,
		&sampleValuesJSON,
	)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, entity.ErrProfileNotFound
	}
	if err != nil {
		return nil, err
	}

	profile.Type = valueobject.ProfileType(profileType)
	profile.Duration = time.Duration(durationNs)

	if err := json.Unmarshal(metadataJSON, &profile.Metadata); err != nil {
		profile.Metadata = entity.ProfileMetadata{}
	}

	if err := json.Unmarshal(sampleValuesJSON, &profile.SampleValues); err != nil {
		profile.SampleValues = make(map[string]entity.SampleValue)
	}

	return &profile, nil
}

func (r *ProfileRepository) scanProfileFromRows(rows *sql.Rows) (*entity.Profile, error) {
	var profile entity.Profile
	var profileType string
	var durationNs int64
	var metadataJSON []byte
	var sampleValuesJSON []byte

	err := rows.Scan(
		&profile.ID,
		&profile.TargetID,
		&profileType,
		&profile.StoragePath,
		&profile.Size,
		&durationNs,
		&profile.CollectedAt,
		&metadataJSON,
		&profile.TotalValue,
		&profile.Unit,
		&sampleValuesJSON,
	)
	if err != nil {
		return nil, err
	}

	profile.Type = valueobject.ProfileType(profileType)
	profile.Duration = time.Duration(durationNs)

	if err := json.Unmarshal(metadataJSON, &profile.Metadata); err != nil {
		profile.Metadata = entity.ProfileMetadata{}
	}

	if err := json.Unmarshal(sampleValuesJSON, &profile.SampleValues); err != nil {
		profile.SampleValues = make(map[string]entity.SampleValue)
	}

	return &profile, nil
}
