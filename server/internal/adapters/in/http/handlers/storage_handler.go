package handlers

import (
	"net/http"

	"github.com/sorohimm/profer/server/internal/ports/in"
)

type StorageHandler struct {
	storageService in.StorageService
}

func NewStorageHandler(storageService in.StorageService) *StorageHandler {
	return &StorageHandler{
		storageService: storageService,
	}
}

func (h *StorageHandler) GetStorageInfo(w http.ResponseWriter, r *http.Request) {
	info, err := h.storageService.GetStorageInfo(r.Context(), 5)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	var response StorageInfoResponse
	response.From(info)
	writeJSON(w, http.StatusOK, response)
}

func (h *StorageHandler) UpdateAccountStorageLimit(w http.ResponseWriter, r *http.Request) {
	var req updateAccountStorageLimitHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.storageService.UpdateAccountStorageLimit(r.Context(), req.LimitBytes); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

func (h *StorageHandler) UpdateProjectStorageLimit(w http.ResponseWriter, r *http.Request) {
	var req updateProjectStorageLimitHTTPRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.storageService.UpdateProjectStorageLimit(r.Context(), req.ProjectID, req.LimitBytes); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

func (h *StorageHandler) ClearProjectData(w http.ResponseWriter, r *http.Request) {
	var req idRequest
	if err := req.Bind(r); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := req.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	if err := h.storageService.ResetProjectStorageCounter(r.Context(), req.ID); err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "cleared"})
}
