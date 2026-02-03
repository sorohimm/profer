package handlers

import (
	"errors"
	"net/http"

	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/ports/in"
)

type ProjectHandler struct {
	projectService in.ProjectService
	tokenService   in.AgentTokenService
}

func NewProjectHandler(
	projectUsecase in.ProjectService,
	apiKeyUsecase in.AgentTokenService,
) *ProjectHandler {
	return &ProjectHandler{
		projectService: projectUsecase,
		tokenService:   apiKeyUsecase,
	}
}

type ProjectRequest struct {
	Name string `json:"name"`
	Slug string `json:"slug,omitempty"`
}

type APIKeyRequest struct {
	Name string `json:"name"`
}

func (h *ProjectHandler) List(w http.ResponseWriter, r *http.Request) {
	projects, err := h.projectService.List(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	response := ProjectListResponse{
		Projects: make([]ProjectResponse, len(projects)),
	}

	for i, p := range projects {
		response.Projects[i].From(p)
	}

	writeJSON(w, http.StatusOK, response)
}

func (h *ProjectHandler) Create(w http.ResponseWriter, r *http.Request) {
	var req createProjectHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	project, err := h.projectService.Create(r.Context(), req.ToServiceRequest())
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, entity.ErrInvalidProjectName) {
			status = http.StatusBadRequest
		} else if errors.Is(err, entity.ErrProjectExists) {
			status = http.StatusConflict
		}
		writeError(w, status, err.Error())
		return
	}

	var resp ProjectResponse
	resp.From(project)
	writeJSON(w, http.StatusCreated, resp)
}

func (h *ProjectHandler) Get(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	project, err := h.projectService.GetByID(r.Context(), req.ID)
	if err != nil {
		if errors.Is(err, entity.ErrProjectNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var resp ProjectResponse
	resp.From(project)
	writeJSON(w, http.StatusOK, resp)
}

func (h *ProjectHandler) Update(w http.ResponseWriter, r *http.Request) {
	var req updateProjectHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	project, err := h.projectService.Update(r.Context(), req.ID, req.ToServiceRequest())
	if err != nil {
		if errors.Is(err, entity.ErrProjectNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		if errors.Is(err, entity.ErrProjectExists) {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var resp ProjectResponse
	resp.From(project)
	writeJSON(w, http.StatusOK, resp)
}

func (h *ProjectHandler) Delete(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.projectService.Delete(r.Context(), req.ID); err != nil {
		if errors.Is(err, entity.ErrProjectNotFound) {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *ProjectHandler) ListAPIKeys(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	keys, err := h.tokenService.ListByProject(r.Context(), req.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	response := APIKeyListResponse{
		APIKeys: make([]APIKeyInfoResponse, len(keys)),
	}

	for i, k := range keys {
		response.APIKeys[i].From(k)
	}

	writeJSON(w, http.StatusOK, response)
}

func (h *ProjectHandler) CreateAPIKey(w http.ResponseWriter, r *http.Request) {
	var req createAPIKeyHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	result, err := h.tokenService.Create(r.Context(), req.ToServiceRequest())
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, entity.ErrInvalidTokenName) {
			status = http.StatusBadRequest
		}
		writeError(w, status, err.Error())
		return
	}

	var resp APIKeyResponse
	resp.From(result)
	writeJSON(w, http.StatusCreated, resp)
}

func (h *ProjectHandler) RevokeAPIKey(w http.ResponseWriter, r *http.Request) {
	var req keyIDRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.tokenService.Revoke(r.Context(), req.KeyID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "revoked"})
}

func (h *ProjectHandler) DeleteAPIKey(w http.ResponseWriter, r *http.Request) {
	var req keyIDRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.tokenService.Delete(r.Context(), req.KeyID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
