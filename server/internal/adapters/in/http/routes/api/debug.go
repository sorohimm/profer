package api

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type DebugProfileHandler interface {
	GetRawJSON(w http.ResponseWriter, r *http.Request)
}

type DebugRoutes struct {
	profileHandler DebugProfileHandler
}

func NewDebugRoutes(profileHandler DebugProfileHandler) *DebugRoutes {
	return &DebugRoutes{profileHandler: profileHandler}
}

func (dr *DebugRoutes) Register(r chi.Router) {
	r.Route("/profiles", func(r chi.Router) {
		r.Get("/{id}/raw", dr.profileHandler.GetRawJSON)
	})
}
