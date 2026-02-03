package http

import (
	"errors"

	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type ServicesConfig struct {
	Target            in.TargetService
	Profile           in.ProfileService
	Project           in.ProjectService
	AgentToken        in.AgentTokenService
	Storage           in.StorageService
	StatusStore       out.StatusStore
	DashboardSettings out.DashboardSettingsRepository
}

type MiddlewareConfig struct{}

type SettingsConfig struct {
	StorageMode      config.StorageMode
	AllowedOrigins   []string
	AllowCredentials bool
	EnableIngest     bool
	Debug            bool
}

type RouterConfig struct {
	services   ServicesConfig
	middleware MiddlewareConfig
	logger     *logger.Logger
	settings   SettingsConfig
}

func (c *RouterConfig) Services() ServicesConfig { return c.services }

func (c *RouterConfig) Middleware() MiddlewareConfig { return c.middleware }

func (c *RouterConfig) Settings() SettingsConfig { return c.settings }

func (c *RouterConfig) Logger() *logger.Logger { return c.logger }

func (c *RouterConfig) HasProjects() bool {
	return c.services.Project != nil
}

func (c *RouterConfig) HasStatusStore() bool {
	return c.services.StatusStore != nil
}

func (c *RouterConfig) HasStorage() bool {
	return c.services.Storage != nil
}

func (c *RouterConfig) Validate() error {
	if c.services.Target == nil {
		return errors.New("target service is required")
	}
	if c.services.Profile == nil {
		return errors.New("profile service is required")
	}
	return nil
}

type RouterConfigBuilder struct {
	config RouterConfig
}

func NewRouterConfigBuilder() *RouterConfigBuilder {
	return &RouterConfigBuilder{
		config: RouterConfig{
			logger: logger.NewNop(),
		},
	}
}

func (b *RouterConfigBuilder) WithServices(s ServicesConfig) *RouterConfigBuilder {
	b.config.services = s
	return b
}

func (b *RouterConfigBuilder) WithMiddleware(m MiddlewareConfig) *RouterConfigBuilder {
	b.config.middleware = m
	return b
}

func (b *RouterConfigBuilder) WithSettings(s SettingsConfig) *RouterConfigBuilder {
	b.config.settings = s
	return b
}

func (b *RouterConfigBuilder) WithLogger(l *logger.Logger) *RouterConfigBuilder {
	b.config.logger = l
	return b
}

func (b *RouterConfigBuilder) Build() (*RouterConfig, error) {
	if err := b.config.Validate(); err != nil {
		return nil, err
	}
	return &b.config, nil
}
