package handlers

import (
	"errors"
	"net/http"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
)

type TargetHandler struct {
	usecase in.TargetService
}

func NewTargetHandler(usecase in.TargetService) *TargetHandler {
	return &TargetHandler{usecase: usecase}
}

func (h *TargetHandler) List(w http.ResponseWriter, r *http.Request) {
	var req listTargetsRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	filter := req.ToFilter()

	targets, total, err := h.usecase.List(r.Context(), filter)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	response := TargetListResponse{
		Targets: make([]TargetResponse, len(targets)),
		Total:   total,
		Limit:   filter.Limit,
		Offset:  filter.Offset,
	}

	for i, t := range targets {
		response.Targets[i].From(t)
	}

	writeJSON(w, http.StatusOK, response)
}

func (h *TargetHandler) Create(w http.ResponseWriter, r *http.Request) {
	var req createTargetRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	target, err := h.usecase.Create(r.Context(), req.ToServiceRequest())
	if err != nil {
		status := http.StatusInternalServerError
		if entity.IsValidationError(err) {
			status = http.StatusBadRequest
		} else if errors.Is(err, entity.ErrTargetExists) {
			status = http.StatusConflict
		}
		writeError(w, status, err.Error())
		return
	}

	var response TargetResponse
	response.From(target)
	writeJSON(w, http.StatusCreated, response)
}

func (h *TargetHandler) Get(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	target, err := h.usecase.Get(r.Context(), req.ID)
	if err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response TargetResponse
	response.From(target)
	writeJSON(w, http.StatusOK, response)
}

func (h *TargetHandler) Update(w http.ResponseWriter, r *http.Request) {
	var req updateTargetRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	target, err := h.usecase.Update(r.Context(), req.ID, req.ToServiceRequest())
	if err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response TargetResponse
	response.From(target)
	writeJSON(w, http.StatusOK, response)
}

func (h *TargetHandler) Archive(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.usecase.Archive(r.Context(), req.ID); err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "archived"})
}

func (h *TargetHandler) Unarchive(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.usecase.Unarchive(r.Context(), req.ID); err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "unarchived"})
}

func (h *TargetHandler) Enable(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.usecase.Enable(r.Context(), req.ID); err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "enabled"})
}

func (h *TargetHandler) Disable(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.usecase.Disable(r.Context(), req.ID); err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "disabled"})
}

func (h *TargetHandler) ResetToCodeDefaults(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	target, err := h.usecase.ResetToCodeDefaults(r.Context(), req.ID)
	if err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		if errors.Is(err, entity.ErrNoCodeConfig) {
			writeError(w, http.StatusBadRequest, "no SDK config available to reset to")
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response TargetResponse
	response.From(target)
	writeJSON(w, http.StatusOK, response)
}

func (h *TargetHandler) TestConnection(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	result, err := h.usecase.TestConnection(r.Context(), req.ID)
	if err != nil {
		if errors.Is(err, entity.ErrTargetNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response ConnectionTestResponse
	response.From(result)
	writeJSON(w, http.StatusOK, response)
}

type TestURLRequest struct {
	Headers            map[string]string `json:"headers"`
	URL                string            `json:"url"`
	InsecureSkipVerify bool              `json:"insecureSkipVerify"`
}

func (h *TargetHandler) TestURL(w http.ResponseWriter, r *http.Request) {
	var req testTargetURLRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	result, err := h.usecase.TestURL(
		r.Context(),
		req.URL,
		req.Headers,
		req.InsecureSkipVerify,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response ConnectionTestResponse
	response.From(result)
	writeJSON(w, http.StatusOK, response)
}

func (h *TargetHandler) SuggestNames(w http.ResponseWriter, r *http.Request) {
	var req suggestNamesRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	suggestions, err := h.usecase.GetNameSuggestions(
		r.Context(),
		req.Query,
		req.ProjectID,
		req.Limit,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	if suggestions == nil {
		suggestions = []string{}
	}

	writeJSON(w, http.StatusOK, SuggestionsResponse{Suggestions: suggestions})
}

func (h *TargetHandler) SuggestLabels(w http.ResponseWriter, r *http.Request) {
	var req suggestLabelsRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var suggestions []string
	var err error

	switch req.LabelType {
	case "value":
		suggestions, err = h.usecase.GetLabelValueSuggestions(
			r.Context(),
			req.Key,
			req.Query,
			req.ProjectID,
			req.Limit,
		)
	default:
		suggestions, err = h.usecase.GetLabelKeySuggestions(
			r.Context(),
			req.Query,
			req.ProjectID,
			req.Limit,
		)
	}

	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	if suggestions == nil {
		suggestions = []string{}
	}

	writeJSON(w, http.StatusOK, SuggestionsResponse{Suggestions: suggestions})
}
