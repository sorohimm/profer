package api

import (
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/sorohimm/profer/server/internal/adapters/in/http/routes"
)

type Routes struct {
	v1    routes.RouteRegistrar
	debug routes.RouteRegistrar
}

type Config struct {
	V1    routes.RouteRegistrar
	Debug routes.RouteRegistrar
}

func NewRoutes(cfg Config) *Routes {
	return &Routes{
		v1:    cfg.V1,
		debug: cfg.Debug,
	}
}

func (r *Routes) Register(router chi.Router) {
	router.Route("/api", func(router chi.Router) {
		router.Use(middleware.SetHeader("Content-Type", "application/json"))

		if r.debug != nil {
			router.Route("/debug", func(router chi.Router) {
				r.debug.Register(router)
			})
		}

		if r.v1 != nil {
			router.Route("/v1", func(router chi.Router) {
				r.v1.Register(router)
			})
		}
	})
}
