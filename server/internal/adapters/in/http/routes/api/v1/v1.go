package v1

import (
	"github.com/go-chi/chi/v5"

	"github.com/sorohimm/profer/server/internal/adapters/in/http/routes"
)

type Routes struct {
	registrars []routes.RouteRegistrar
}

type Config struct {
	Registrars []routes.RouteRegistrar
}

func NewRoutes(cfg Config) *Routes {
	return &Routes{
		registrars: cfg.Registrars,
	}
}

func (r *Routes) Register(router chi.Router) {
	for _, reg := range r.registrars {
		reg.Register(router)
	}
}
