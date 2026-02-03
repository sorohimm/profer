package v1

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type ProjectStorageHandler interface {
	GetStorageInfo(w http.ResponseWriter, r *http.Request)
	UpdateAccountStorageLimit(w http.ResponseWriter, r *http.Request)
}

type StorageRoutes struct {
	handler ProjectStorageHandler
}

func NewStorageRoutes(handler ProjectStorageHandler) *StorageRoutes {
	return &StorageRoutes{handler: handler}
}

func (sr *StorageRoutes) Register(r chi.Router) {
	r.Route("/storage", func(r chi.Router) {
		r.Get("/", sr.handler.GetStorageInfo)
		r.Put("/limit", sr.handler.UpdateAccountStorageLimit)
	})
}
