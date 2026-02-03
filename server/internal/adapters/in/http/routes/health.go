package routes

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type HealthRoutes struct{}

func NewHealthRoutes() *HealthRoutes {
	return &HealthRoutes{}
}

func (h *HealthRoutes) Register(r chi.Router) {
	r.Get("/health", h.health)
	r.Get("/ready", h.ready)
}

func (h *HealthRoutes) health(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"healthy"}`))
}

func (h *HealthRoutes) ready(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(`{"status":"ready"}`))
}
