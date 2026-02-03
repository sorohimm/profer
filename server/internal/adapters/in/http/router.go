package http

import (
	"context"
	"embed"
	"net/http"

	"github.com/go-chi/chi/v5"

	"github.com/sorohimm/profer/server/internal/adapters/in/http/handlers"
	"github.com/sorohimm/profer/server/internal/adapters/in/http/middleware"
	"github.com/sorohimm/profer/server/internal/adapters/in/http/routes"
	"github.com/sorohimm/profer/server/internal/adapters/in/http/routes/api"
	apiV1 "github.com/sorohimm/profer/server/internal/adapters/in/http/routes/api/v1"
)

type Router struct {
	config   *RouterConfig
	staticFS embed.FS

	targetHandler            *handlers.TargetHandler
	profileHandler           *handlers.ProfileHandler
	projectHandler           *handlers.ProjectHandler
	storageHandler           *handlers.StorageHandler
	wsHandler                *handlers.WebSocketHandler
	dashboardSettingsHandler *handlers.DashboardSettingsHandler
	identityMiddleware       *middleware.IdentityMiddleware
}

func NewRouter(config *RouterConfig, staticFS embed.FS) *Router {
	rt := &Router{
		config:             config,
		staticFS:           staticFS,
		identityMiddleware: middleware.NewIdentityMiddleware(),
	}

	rt.targetHandler = handlers.NewTargetHandler(config.Services().Target)

	rt.profileHandler = handlers.NewProfileHandler(config.Services().Profile)

	if config.HasProjects() {
		rt.projectHandler = handlers.NewProjectHandler(
			config.Services().Project,
			config.Services().AgentToken,
		)
	}

	if config.HasStorage() {
		rt.storageHandler = handlers.NewStorageHandler(config.Services().Storage)
	}

	if config.HasStatusStore() {
		rt.wsHandler = handlers.NewWebSocketHandler(config.Services().StatusStore, config.Logger())
	}

	if config.Services().DashboardSettings != nil {
		rt.dashboardSettingsHandler = handlers.NewDashboardSettingsHandler(config.Services().DashboardSettings)
	}

	return rt
}

func (rt *Router) Handler() http.Handler {
	r := chi.NewRouter()

	rt.applyMiddleware(r)
	rt.registerRoutes(r)

	return r
}

func (rt *Router) Start(ctx context.Context) error {
	if rt.wsHandler != nil {
		return rt.wsHandler.Start(ctx)
	}
	return nil
}

func (rt *Router) applyMiddleware(r chi.Router) {
	cfg := middleware.Config{
		Logger:           rt.config.Logger(),
		AllowedOrigins:   rt.config.Settings().AllowedOrigins,
		AllowCredentials: rt.config.Settings().AllowCredentials,
	}

	for _, mw := range middleware.Stack(cfg) {
		r.Use(mw)
	}

	r.Use(rt.identityMiddleware.Inject)
}

func (rt *Router) registerRoutes(r chi.Router) {
	routes.NewHealthRoutes().Register(r)

	if rt.wsHandler != nil {
		r.Get("/ws", rt.wsHandler.ServeHTTP)
	}

	api.NewRoutes(api.Config{
		V1:    rt.buildV1Routes(),
		Debug: api.NewDebugRoutes(rt.profileHandler),
	}).Register(r)

	routes.NewStaticRoutes(rt.staticFS).Register(r)
}

func (rt *Router) buildV1Routes() routes.RouteRegistrar {
	var registrars []routes.RouteRegistrar

	registrars = append(registrars, apiV1.NewTargetRoutes(rt.targetHandler))

	registrars = append(registrars, apiV1.NewProfileRoutes(rt.profileHandler))

	if rt.projectHandler != nil {
		registrars = append(registrars,
			apiV1.NewProjectRoutes(rt.projectHandler, rt.storageHandler))
	}

	if rt.storageHandler != nil {
		registrars = append(registrars, apiV1.NewStorageRoutes(rt.storageHandler))
	}

	if rt.dashboardSettingsHandler != nil {
		registrars = append(registrars, apiV1.NewDashboardSettingsRoutes(rt.dashboardSettingsHandler))
	}

	return apiV1.NewRoutes(apiV1.Config{
		Registrars: registrars,
	})
}
