package v1

import (
	"net/http"

	"github.com/go-chi/chi/v5"
)

type TargetHandler interface {
	List(w http.ResponseWriter, r *http.Request)
	Get(w http.ResponseWriter, r *http.Request)
	Create(w http.ResponseWriter, r *http.Request)
	Update(w http.ResponseWriter, r *http.Request)
	Archive(w http.ResponseWriter, r *http.Request)
	Unarchive(w http.ResponseWriter, r *http.Request)
	Enable(w http.ResponseWriter, r *http.Request)
	Disable(w http.ResponseWriter, r *http.Request)
	TestConnection(w http.ResponseWriter, r *http.Request)
	TestURL(w http.ResponseWriter, r *http.Request)
	ResetToCodeDefaults(w http.ResponseWriter, r *http.Request)
	SuggestNames(w http.ResponseWriter, r *http.Request)
	SuggestLabels(w http.ResponseWriter, r *http.Request)
}

type TargetRoutes struct {
	handler TargetHandler
}

func NewTargetRoutes(handler TargetHandler) *TargetRoutes {
	return &TargetRoutes{handler: handler}
}

func (tr *TargetRoutes) Register(r chi.Router) {
	r.Route("/targets", func(r chi.Router) {
		r.Get("/", tr.handler.List)
		r.Post("/", tr.handler.Create)
		r.Post("/test-url", tr.handler.TestURL)

		r.Get("/suggestions/names", tr.handler.SuggestNames)
		r.Get("/suggestions/labels", tr.handler.SuggestLabels)

		r.Get("/{id}", tr.handler.Get)
		r.Put("/{id}", tr.handler.Update)
		r.Post("/{id}/archive", tr.handler.Archive)
		r.Post("/{id}/unarchive", tr.handler.Unarchive)
		r.Post("/{id}/enable", tr.handler.Enable)
		r.Post("/{id}/disable", tr.handler.Disable)
		r.Post("/{id}/test", tr.handler.TestConnection)
		r.Post("/{id}/reset-to-code", tr.handler.ResetToCodeDefaults)
	})
}
