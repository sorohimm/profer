package routes

import "github.com/go-chi/chi/v5"

type RouteRegistrar interface {
	Register(r chi.Router)
}

type RouteGroup struct {
	registrars []RouteRegistrar
}

func (g *RouteGroup) Register(r chi.Router) {
	for _, reg := range g.registrars {
		reg.Register(r)
	}
}

type Func func(chi.Router)

func (f Func) Register(r chi.Router) {
	f(r)
}
