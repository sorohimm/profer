package v1

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type ProfileHandler interface {
	List(w http.ResponseWriter, r *http.Request)
	Get(w http.ResponseWriter, r *http.Request)
	GetData(w http.ResponseWriter, r *http.Request)
	GetFlameGraph(w http.ResponseWriter, r *http.Request)
	GetChartData(w http.ResponseWriter, r *http.Request)
	Collect(w http.ResponseWriter, r *http.Request)
	Delete(w http.ResponseWriter, r *http.Request)
	Compare(w http.ResponseWriter, r *http.Request)
	GetDiffFlameGraph(w http.ResponseWriter, r *http.Request)
}

type ProfileRoutes struct {
	handler ProfileHandler
}

func NewProfileRoutes(handler ProfileHandler) *ProfileRoutes {
	return &ProfileRoutes{handler: handler}
}

func (pr *ProfileRoutes) Register(r chi.Router) {
	r.Route("/profiles", func(r chi.Router) {
		r.Get("/", pr.handler.List)
		r.Get("/chart", pr.handler.GetChartData)
		r.Post("/collect", pr.handler.Collect)
		r.Get("/{id}", pr.handler.Get)
		r.Get("/{id}/data", pr.handler.GetData)
		r.Get("/{id}/flamegraph", pr.handler.GetFlameGraph)
		r.Delete("/{id}", pr.handler.Delete)
		r.Post("/compare", pr.handler.Compare)
		r.Get("/compare/flamegraph", pr.handler.GetDiffFlameGraph)
	})
}
