package routes

import (
	"embed"
	"io/fs"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
)

type StaticRoutes struct {
	fs embed.FS
}

func NewStaticRoutes(staticFS embed.FS) *StaticRoutes {
	return &StaticRoutes{fs: staticFS}
}

func (s *StaticRoutes) Register(r chi.Router) {
	handler := s.createHandler()
	r.Get("/*", handler)
}

func (s *StaticRoutes) createHandler() http.HandlerFunc {
	subFS, err := fs.Sub(s.fs, "frontend/dist")
	if err != nil {
		subFS = s.fs
	}

	fileServer := http.FileServer(http.FS(subFS))

	return func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path

		if path != "/" && !strings.HasSuffix(path, "/") {
			if _, err := fs.Stat(subFS, strings.TrimPrefix(path, "/")); err == nil {
				if strings.HasSuffix(path, ".js") || strings.HasSuffix(path, ".css") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				} else if strings.HasSuffix(path, ".html") {
					w.Header().Set("Cache-Control", "no-cache")
				}
				fileServer.ServeHTTP(w, r)
				return
			}
		}

		r.URL.Path = "/"
		w.Header().Set("Cache-Control", "no-cache")
		fileServer.ServeHTTP(w, r)
	}
}
