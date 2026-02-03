package handlers

import (
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	"github.com/google/pprof/profile"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
)

const unitBytes = "bytes"

type ProfileHandler struct {
	profileService in.ProfileService
}

func NewProfileHandler(usecase in.ProfileService) *ProfileHandler {
	return &ProfileHandler{profileService: usecase}
}

type CollectRequest struct {
	TargetID    string `json:"targetId"`
	ProfileType string `json:"profileType"`
	Duration    string `json:"duration,omitempty"`
}

type CompareRequest struct {
	Threshold  *int64 `json:"threshold,omitempty"`
	BaseID     string `json:"baseId"`
	TargetID   string `json:"targetId"`
	SampleType string `json:"sampleType,omitempty"`
}

func (h *ProfileHandler) List(w http.ResponseWriter, r *http.Request) {
	var req listProfilesRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	filter := req.ToFilter()

	result, err := h.profileService.List(r.Context(), filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	responses := calculateProfileDeltas(result.Profiles)

	response := ProfileListResponse{
		Profiles:       responses,
		Total:          result.Total,
		Limit:          filter.Limit,
		Offset:         filter.Offset,
		IntervalCounts: result.IntervalCounts,
	}

	writeJSON(w, http.StatusOK, response)
}

func calculateProfileDeltas(profiles []*entity.Profile) []ProfileResponse {
	responses := make([]ProfileResponse, len(profiles))

	groups := make(map[string][]*entity.Profile)
	for _, p := range profiles {
		key := p.TargetID + "-" + string(p.Type)
		groups[key] = append(groups[key], p)
	}

	positionInGroup := make(map[string]int)
	for _, profs := range groups {
		for i, p := range profs {
			positionInGroup[p.ID] = i
		}
	}

	for i, p := range profiles {
		var resp ProfileResponse
		resp.From(p)

		key := p.TargetID + "-" + string(p.Type)
		group := groups[key]
		pos := positionInGroup[p.ID]

		if pos+1 < len(group) {
			prev := group[pos+1]

			resp.Delta = p.Size - prev.Size
			if prev.Size > 0 {
				resp.DeltaPercent = float64(resp.Delta) / float64(prev.Size) * 100
			}

			const trendThreshold = 5.0
			switch {
			case resp.DeltaPercent > trendThreshold:
				resp.Trend = "up"
			case resp.DeltaPercent < -trendThreshold:
				resp.Trend = "down"
			default:
				resp.Trend = "stable"
			}
		} else {
			resp.Trend = "stable"
		}

		responses[i] = resp
	}

	return responses
}

func (h *ProfileHandler) Collect(w http.ResponseWriter, r *http.Request) {
	var req collectProfileHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	profile, err := h.profileService.CollectProfile(r.Context(), req.ToServiceRequest())
	if err != nil {
		h.handleError(w, err)
		return
	}

	var resp ProfileResponse
	resp.From(profile)
	writeJSON(w, http.StatusCreated, resp)
}

func (h *ProfileHandler) Get(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	profile, err := h.profileService.Get(r.Context(), req.ID)
	if err != nil {
		h.handleError(w, err)
		return
	}

	var resp ProfileResponse
	resp.From(profile)
	writeJSON(w, http.StatusOK, resp)
}

func (h *ProfileHandler) GetData(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	profile, err := h.profileService.Get(r.Context(), req.ID)
	if err != nil {
		h.handleError(w, err)
		return
	}

	filename := formatProfileFilename(profile)

	if streamer, ok := h.profileService.(interface {
		GetProfileDataStream(ctx interface{ Done() <-chan struct{} }, id string) (io.ReadCloser, int64, error)
	}); ok {
		reader, size, err := streamer.GetProfileDataStream(r.Context(), req.ID)
		if err != nil {
			h.handleError(w, err)
			return
		}
		defer reader.Close()

		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", "attachment; filename=\""+filename+"\"")
		if size > 0 {
			w.Header().Set("Content-Length", strconv.FormatInt(size, 10))
		}

		_, _ = io.Copy(w, reader) //nolint:errcheck
		return
	}

	data, err := h.profileService.GetRaw(r.Context(), req.ID)
	if err != nil {
		h.handleError(w, err)
		return
	}

	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", "attachment; filename=\""+filename+"\"")
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	_, _ = w.Write(data) //nolint:errcheck
}

func formatProfileFilename(p *entity.Profile) string {
	timestamp := p.CollectedAt.Format("20060102-150405")
	return string(p.Type) + "-" + timestamp + ".pb.gz"
}

func (h *ProfileHandler) GetRawJSON(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	data, err := h.profileService.GetRaw(r.Context(), req.ID)
	if err != nil {
		h.handleError(w, err)
		return
	}

	prof, err := profile.ParseData(data)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to parse profile: "+err.Error())
		return
	}

	result := convertProfileToJSON(prof)

	writeJSON(w, http.StatusOK, result)
}

type RawProfileJSON struct {
	PeriodType        *SampleTypeJSON  `json:"periodType,omitempty"`
	KeepFrames        string           `json:"keepFrames,omitempty"`
	DropFrames        string           `json:"dropFrames,omitempty"`
	DefaultSampleType string           `json:"defaultSampleType,omitempty"`
	Locations         []LocationJSON   `json:"locations"`
	Functions         []FunctionJSON   `json:"functions"`
	Mappings          []MappingJSON    `json:"mappings"`
	SampleType        []SampleTypeJSON `json:"sampleType"`
	Samples           []SampleJSON     `json:"samples"`
	Comment           []string         `json:"comment,omitempty"`
	TimeNanos         int64            `json:"timeNanos"`
	DurationNanos     int64            `json:"durationNanos"`
	Period            int64            `json:"period"`
}

type SampleTypeJSON struct {
	Type string `json:"type"`
	Unit string `json:"unit"`
}

type SampleJSON struct {
	Labels      map[string]string `json:"labels,omitempty"`
	LocationIDs []uint64          `json:"locationIds"`
	Values      []int64           `json:"values"`
}

type LocationJSON struct {
	Lines     []LineJSON `json:"lines"`
	ID        uint64     `json:"id"`
	Address   uint64     `json:"address"`
	MappingID uint64     `json:"mappingId,omitempty"`
}

type LineJSON struct {
	FunctionID uint64 `json:"functionId"`
	Line       int64  `json:"line"`
}

type FunctionJSON struct {
	Name       string `json:"name"`
	SystemName string `json:"systemName,omitempty"`
	Filename   string `json:"filename,omitempty"`
	ID         uint64 `json:"id"`
	StartLine  int64  `json:"startLine,omitempty"`
}

type MappingJSON struct {
	File            string `json:"file,omitempty"`
	BuildID         string `json:"buildId,omitempty"`
	ID              uint64 `json:"id"`
	Start           uint64 `json:"start"`
	Limit           uint64 `json:"limit"`
	Offset          uint64 `json:"offset"`
	HasFunctions    bool   `json:"hasFunctions"`
	HasFilenames    bool   `json:"hasFilenames"`
	HasLineNumbers  bool   `json:"hasLineNumbers"`
	HasInlineFrames bool   `json:"hasInlineFrames"`
}

func convertProfileToJSON(prof *profile.Profile) *RawProfileJSON {
	result := &RawProfileJSON{
		SampleType:    make([]SampleTypeJSON, len(prof.SampleType)),
		Samples:       make([]SampleJSON, len(prof.Sample)),
		Locations:     make([]LocationJSON, len(prof.Location)),
		Functions:     make([]FunctionJSON, len(prof.Function)),
		Mappings:      make([]MappingJSON, len(prof.Mapping)),
		TimeNanos:     prof.TimeNanos,
		DurationNanos: prof.DurationNanos,
		Period:        prof.Period,
	}

	for i, st := range prof.SampleType {
		result.SampleType[i] = SampleTypeJSON{
			Type: st.Type,
			Unit: st.Unit,
		}
	}

	if prof.PeriodType != nil {
		result.PeriodType = &SampleTypeJSON{
			Type: prof.PeriodType.Type,
			Unit: prof.PeriodType.Unit,
		}
	}

	result.DropFrames = prof.DropFrames
	result.KeepFrames = prof.KeepFrames

	result.Comment = prof.Comments

	result.DefaultSampleType = prof.DefaultSampleType

	for i, m := range prof.Mapping {
		result.Mappings[i] = MappingJSON{
			ID:              m.ID,
			Start:           m.Start,
			Limit:           m.Limit,
			Offset:          m.Offset,
			File:            m.File,
			BuildID:         m.BuildID,
			HasFunctions:    m.HasFunctions,
			HasFilenames:    m.HasFilenames,
			HasLineNumbers:  m.HasLineNumbers,
			HasInlineFrames: m.HasInlineFrames,
		}
	}

	for i, f := range prof.Function {
		result.Functions[i] = FunctionJSON{
			ID:         f.ID,
			Name:       f.Name,
			SystemName: f.SystemName,
			Filename:   f.Filename,
			StartLine:  f.StartLine,
		}
	}

	for i, loc := range prof.Location {
		locJSON := LocationJSON{
			ID:      loc.ID,
			Address: loc.Address,
			Lines:   make([]LineJSON, len(loc.Line)),
		}
		if loc.Mapping != nil {
			locJSON.MappingID = loc.Mapping.ID
		}
		for j, line := range loc.Line {
			lineJSON := LineJSON{
				Line: line.Line,
			}
			if line.Function != nil {
				lineJSON.FunctionID = line.Function.ID
			}
			locJSON.Lines[j] = lineJSON
		}
		result.Locations[i] = locJSON
	}

	for i, s := range prof.Sample {
		sampleJSON := SampleJSON{
			LocationIDs: make([]uint64, len(s.Location)),
			Values:      s.Value,
		}
		for j, loc := range s.Location {
			sampleJSON.LocationIDs[j] = loc.ID
		}
		if len(s.Label) > 0 {
			sampleJSON.Labels = make(map[string]string)
			for k, vals := range s.Label {
				if len(vals) > 0 {
					sampleJSON.Labels[k] = vals[0]
				}
			}
		}
		result.Samples[i] = sampleJSON
	}

	return result
}

func (h *ProfileHandler) GetFlameGraph(w http.ResponseWriter, r *http.Request) {
	var req getFlameGraphRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	data, err := h.profileService.GetFlameGraph(r.Context(), req.ID, req.SampleType)
	if err != nil {
		h.handleError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, data)
}

func (h *ProfileHandler) Delete(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.profileService.Delete(r.Context(), req.ID); err != nil {
		h.handleError(w, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *ProfileHandler) Compare(w http.ResponseWriter, r *http.Request) {
	var req compareProfilesHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	comparison, err := h.profileService.CompareProfiles(r.Context(), req.BaseID, req.TargetID, req.SampleType)
	if err != nil {
		h.handleError(w, err)
		return
	}

	var threshold int64
	if req.Threshold != nil {
		threshold = *req.Threshold
	}

	var response ComparisonResponse
	response.FromWithThreshold(comparison, threshold)
	writeJSON(w, http.StatusOK, response)
}

func (h *ProfileHandler) GetDiffFlameGraph(w http.ResponseWriter, r *http.Request) {
	var req getDiffFlameGraphRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	data, err := h.profileService.GetDiffFlameGraph(r.Context(), req.BaseID, req.TargetID, req.SampleType)
	if err != nil {
		h.handleError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, data)
}

func (h *ProfileHandler) GetChartData(w http.ResponseWriter, r *http.Request) {
	var req getChartDataRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	chartData, total, err := h.profileService.GetChartData(
		r.Context(),
		req.TargetID,
		req.StartTime,
		req.EndTime,
		req.MaxPoints,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	response := ChartDataResponse{
		TargetID: req.TargetID,
		Series:   make([]ChartSeriesResponse, 0, len(chartData)),
		Total:    total,
	}

	for profileType, points := range chartData {
		series := ChartSeriesResponse{
			Type:   string(profileType),
			Points: make([]ChartDataPoint, len(points)),
		}
		for i, p := range points {
			value, unit := getChartValue(profileType, p)
			point := ChartDataPoint{
				ProfileID: p.ID,
				Timestamp: p.CollectedAt.Format(time.RFC3339),
				Size:      p.Size,
				Value:     value,
				Unit:      unit,
			}

			if len(p.SampleValues) > 0 {
				point.SampleValues = make(map[string]SampleValueResponse)
				for k, v := range p.SampleValues {
					point.SampleValues[k] = SampleValueResponse{
						Value: v.Value,
						Unit:  v.Unit,
					}
				}
			}

			series.Points[i] = point
		}
		response.Series = append(response.Series, series)
	}

	writeJSON(w, http.StatusOK, response)
}

func (*ProfileHandler) handleError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, entity.ErrProfileNotFound):
		writeError(w, http.StatusNotFound, "profile not found")
	case errors.Is(err, entity.ErrTargetNotFound):
		writeError(w, http.StatusNotFound, "target not found")
	case errors.Is(err, entity.ErrProfileTypeMismatch):
		writeError(w, http.StatusBadRequest, "profile types must match for comparison")
	case errors.Is(err, entity.ErrInvalidProfileData):
		writeError(w, http.StatusBadRequest, "invalid profile data")
	case errors.Is(err, entity.ErrCollectionFailed):
		writeError(w, http.StatusBadGateway, "failed to collect profile from target")
	case errors.Is(err, entity.ErrStorageFailed):
		writeError(w, http.StatusInternalServerError, "failed to store profile")
	case errors.Is(err, entity.ErrReadFailed):
		writeError(w, http.StatusInternalServerError, "failed to read profile data")
	default:
		writeError(w, http.StatusInternalServerError, err.Error())
	}
}

func getChartValue(profileType valueobject.ProfileType, p *entity.Profile) (int64, string) {
	if p.Unit != "" {
		return p.TotalValue, p.Unit
	}

	switch profileType {
	case valueobject.ProfileTypeGoroutine:
		if p.Metadata.NumGoroutine > 0 {
			return int64(p.Metadata.NumGoroutine), "count"
		}
		return p.Size, unitBytes

	case valueobject.ProfileTypeHeap:
		if p.Metadata.MemStats != nil && p.Metadata.MemStats.Alloc > 0 {
			return int64(p.Metadata.MemStats.Alloc), unitBytes
		}
		return p.Size, unitBytes

	case valueobject.ProfileTypeAllocs:
		if p.Metadata.MemStats != nil && p.Metadata.MemStats.TotalAlloc > 0 {
			return int64(p.Metadata.MemStats.TotalAlloc), unitBytes
		}
		return p.Size, unitBytes

	case valueobject.ProfileTypeCPU:
		return p.TotalValue, "count"

	case valueobject.ProfileTypeBlock, valueobject.ProfileTypeMutex:
		return p.Size, unitBytes

	default:
		return p.Size, unitBytes
	}
}
