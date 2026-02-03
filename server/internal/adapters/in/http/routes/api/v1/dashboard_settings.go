package v1

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type DashboardSettingsHandler interface {
	Get(w http.ResponseWriter, r *http.Request)
	Update(w http.ResponseWriter, r *http.Request)
	Delete(w http.ResponseWriter, r *http.Request)
}

type DashboardSettingsRoutes struct {
	handler DashboardSettingsHandler
}

func NewDashboardSettingsRoutes(handler DashboardSettingsHandler) *DashboardSettingsRoutes {
	return &DashboardSettingsRoutes{handler: handler}
}

func (r *DashboardSettingsRoutes) Register(router chi.Router) {
	router.Route("/targets/{id}/dashboard-settings", func(router chi.Router) {
		router.Get("/", r.handler.Get)
		router.Put("/", r.handler.Update)
		router.Delete("/", r.handler.Delete)
	})
}
