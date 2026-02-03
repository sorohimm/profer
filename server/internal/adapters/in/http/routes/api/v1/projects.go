package v1

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type ProjectHandler interface {
	List(w http.ResponseWriter, r *http.Request)
	Get(w http.ResponseWriter, r *http.Request)
	Create(w http.ResponseWriter, r *http.Request)
	Update(w http.ResponseWriter, r *http.Request)
	Delete(w http.ResponseWriter, r *http.Request)
	ListAPIKeys(w http.ResponseWriter, r *http.Request)
	CreateAPIKey(w http.ResponseWriter, r *http.Request)
	RevokeAPIKey(w http.ResponseWriter, r *http.Request)
	DeleteAPIKey(w http.ResponseWriter, r *http.Request)
}

type StorageHandler interface {
	UpdateProjectStorageLimit(w http.ResponseWriter, r *http.Request)
	ClearProjectData(w http.ResponseWriter, r *http.Request)
}

type ProjectRoutes struct {
	handler        ProjectHandler
	storageHandler StorageHandler
}

func NewProjectRoutes(
	handler ProjectHandler,
	storageHandler StorageHandler,
) *ProjectRoutes {
	return &ProjectRoutes{
		handler:        handler,
		storageHandler: storageHandler,
	}
}

func (pr *ProjectRoutes) Register(r chi.Router) {
	r.Route("/projects", func(r chi.Router) {
		r.Get("/", pr.handler.List)
		r.Post("/", pr.handler.Create)
		r.Get("/{id}", pr.handler.Get)
		r.Put("/{id}", pr.handler.Update)
		r.Delete("/{id}", pr.handler.Delete)
		r.Get("/{id}/apikeys", pr.handler.ListAPIKeys)
		r.Post("/{id}/apikeys", pr.handler.CreateAPIKey)
		r.Post("/{id}/apikeys/{keyId}/revoke", pr.handler.RevokeAPIKey)
		r.Delete("/{id}/apikeys/{keyId}", pr.handler.DeleteAPIKey)

		if pr.storageHandler != nil {
			r.Put("/{id}/storage/limit", pr.storageHandler.UpdateProjectStorageLimit)
			r.Post("/{id}/storage/clear", pr.storageHandler.ClearProjectData)
		}
	})
}
