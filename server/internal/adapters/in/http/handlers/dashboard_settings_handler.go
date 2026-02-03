package handlers

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

type DashboardSettingsHandler struct {
	repo out.DashboardSettingsRepository
}

func NewDashboardSettingsHandler(repo out.DashboardSettingsRepository) *DashboardSettingsHandler {
	return &DashboardSettingsHandler{repo: repo}
}

type DashboardSettingsRequest struct {
	GridLayouts     *entity.GridLayouts             `json:"gridLayouts,omitempty"`
	ChartSettings   map[string]entity.ChartSettings `json:"chartSettings,omitempty"`
	SelectedMetrics map[string]string               `json:"selectedMetrics,omitempty"`
}

type DashboardSettingsResponse struct {
	TargetID        string                          `json:"targetId"`
	GridLayouts     *entity.GridLayouts             `json:"gridLayouts,omitempty"`
	ChartSettings   map[string]entity.ChartSettings `json:"chartSettings,omitempty"`
	SelectedMetrics map[string]string               `json:"selectedMetrics,omitempty"`
	CreatedAt       string                          `json:"createdAt"`
	UpdatedAt       string                          `json:"updatedAt"`
}

func (r *DashboardSettingsResponse) From(s *entity.DashboardSettings) {
	r.TargetID = s.TargetID
	r.GridLayouts = s.GridLayouts
	r.ChartSettings = s.ChartSettings
	r.SelectedMetrics = s.SelectedMetrics
	r.CreatedAt = s.CreatedAt.Format(time.RFC3339)
	r.UpdatedAt = s.UpdatedAt.Format(time.RFC3339)
}

func (h *DashboardSettingsHandler) Get(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "target id is required")
		return
	}

	settings, err := h.repo.GetByTargetID(r.Context(), targetID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	if settings == nil {
		settings = entity.NewDashboardSettings(targetID)
	}

	var response DashboardSettingsResponse
	response.From(settings)
	writeJSON(w, http.StatusOK, response)
}

func (h *DashboardSettingsHandler) Update(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "target id is required")
		return
	}

	var req DashboardSettingsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	settings, err := h.repo.GetByTargetID(r.Context(), targetID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	if settings == nil {
		settings = entity.NewDashboardSettings(targetID)
	}

	if req.GridLayouts != nil {
		settings.GridLayouts = req.GridLayouts
	}
	if req.ChartSettings != nil {
		settings.ChartSettings = req.ChartSettings
	}
	if req.SelectedMetrics != nil {
		settings.SelectedMetrics = req.SelectedMetrics
	}
	settings.UpdatedAt = time.Now()

	if err := h.repo.Upsert(r.Context(), settings); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response DashboardSettingsResponse
	response.From(settings)
	writeJSON(w, http.StatusOK, response)
}

func (h *DashboardSettingsHandler) Delete(w http.ResponseWriter, r *http.Request) {
	targetID := chi.URLParam(r, "id")
	if targetID == "" {
		writeError(w, http.StatusBadRequest, "target id is required")
		return
	}

	if err := h.repo.Delete(r.Context(), targetID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}
