package postgres

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type ProfileRepository struct {
	pool *pgxpool.Pool
}

func NewProfileRepository(pool *pgxpool.Pool) *ProfileRepository {
	return &ProfileRepository{pool: pool}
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

	//nolint:lll
	query := `
		INSERT INTO profiles (id, target_id, type, storage_path, size, duration_ns, collected_at, metadata, total_value, unit, sample_values)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
	`

	_, err = r.pool.Exec(ctx, query,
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
		SELECT id, target_id, type, storage_path, size, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE id = $1
	`

	return r.scanProfile(r.pool.QueryRow(ctx, query, id))
}

func (r *ProfileRepository) List(
	ctx context.Context,
	filter out.ProfileListFilter,
) (*out.ProfileListResult, error) {
	baseWhere := "1=1"
	baseArgs := make([]any, 0)
	argIndex := 1

	if filter.TargetID != "" {
		baseWhere += fmt.Sprintf(" AND target_id = $%d", argIndex)
		baseArgs = append(baseArgs, filter.TargetID)
		argIndex++
	}

	if len(filter.ProfileTypes) > 0 {
		placeholders := make([]string, len(filter.ProfileTypes))
		for i, pt := range filter.ProfileTypes {
			placeholders[i] = fmt.Sprintf("$%d", argIndex)
			baseArgs = append(baseArgs, string(pt))
			argIndex++
		}
		baseWhere += " AND type IN (" + strings.Join(placeholders, ",") + ")"
	}

	timeWhere := ""
	timeArgs := make([]any, 0)
	timeArgIndex := argIndex

	if len(filter.Intervals) > 0 {
		intervalClauses := make([]string, len(filter.Intervals))
		for i, interval := range filter.Intervals {
			intervalClauses[i] = fmt.Sprintf("(collected_at >= $%d AND collected_at <= $%d)", timeArgIndex, timeArgIndex+1)
			timeArgs = append(timeArgs, interval.StartTime.UTC(), interval.EndTime.UTC())
			timeArgIndex += 2
		}
		timeWhere = " AND (" + strings.Join(intervalClauses, " OR ") + ")"
	} else {
		if filter.StartTime != nil {
			timeWhere += fmt.Sprintf(" AND collected_at >= $%d", timeArgIndex)
			timeArgs = append(timeArgs, filter.StartTime.UTC())
			timeArgIndex++
		}
		if filter.EndTime != nil {
			timeWhere += fmt.Sprintf(" AND collected_at <= $%d", timeArgIndex)
			timeArgs = append(timeArgs, filter.EndTime.UTC())
			timeArgIndex++
		}
	}

	allArgs := append(baseArgs, timeArgs...)

	countQuery := "SELECT COUNT(*) FROM profiles WHERE " + baseWhere + timeWhere
	var total int64
	if err := r.pool.QueryRow(ctx, countQuery, allArgs...).Scan(&total); err != nil {
		return nil, err
	}

	intervalCounts := make(map[string]int64)
	if len(filter.Intervals) > 0 {
		for _, interval := range filter.Intervals {
			countQ := "SELECT COUNT(*) FROM profiles WHERE " + baseWhere +
				fmt.Sprintf(" AND collected_at >= $%d AND collected_at <= $%d", len(baseArgs)+1, len(baseArgs)+2)
			countArgs := append(baseArgs, interval.StartTime.UTC(), interval.EndTime.UTC())
			var count int64
			if err := r.pool.QueryRow(ctx, countQ, countArgs...).Scan(&count); err != nil {
				return nil, err
			}
			intervalCounts[interval.ID] = count
		}
	}

	query := `
		SELECT id, target_id, type, storage_path, size, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE ` + baseWhere + timeWhere + `
		ORDER BY collected_at DESC`

	queryArgs := append([]any{}, allArgs...)
	queryArgIndex := timeArgIndex

	if filter.Limit > 0 {
		query += fmt.Sprintf(" LIMIT $%d", queryArgIndex)
		queryArgs = append(queryArgs, filter.Limit)
		queryArgIndex++
	}
	if filter.Offset > 0 {
		query += fmt.Sprintf(" OFFSET $%d", queryArgIndex)
		queryArgs = append(queryArgs, filter.Offset)
	}

	rows, err := r.pool.Query(ctx, query, queryArgs...)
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
	query := `DELETE FROM profiles WHERE id = $1`
	_, err := r.pool.Exec(ctx, query, id)
	return err
}

func (r *ProfileRepository) DeleteByTargetID(ctx context.Context, targetID string) error {
	query := `DELETE FROM profiles WHERE target_id = $1`
	_, err := r.pool.Exec(ctx, query, targetID)
	return err
}

func (r *ProfileRepository) GetLatestByTarget(
	ctx context.Context,
	targetID string,
	profileType valueobject.ProfileType,
) (*entity.Profile, error) { //nolint:lll
	query := `
		SELECT id, target_id, type, storage_path, size, duration_ns, collected_at, metadata, total_value, unit, sample_values
		FROM profiles
		WHERE target_id = $1 AND type = $2
		ORDER BY collected_at DESC
		LIMIT 1
	`

	return r.scanProfile(r.pool.QueryRow(ctx, query, targetID, string(profileType)))
}

func (r *ProfileRepository) CleanupOldProfiles(
	ctx context.Context,
	before time.Time,
) (int64, error) {
	query := `DELETE FROM profiles WHERE collected_at < $1`
	result, err := r.pool.Exec(ctx, query, before.UTC())
	if err != nil {
		return 0, err
	}
	return result.RowsAffected(), nil
}

func (*ProfileRepository) scanProfile(row pgx.Row) (*entity.Profile, error) {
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

func (*ProfileRepository) scanProfileFromRows(rows pgx.Rows) (*entity.Profile, error) {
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
