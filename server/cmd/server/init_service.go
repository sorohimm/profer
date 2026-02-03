package main

import (
	"context"

	"github.com/sorohimm/profer/server/internal/application/service"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type services struct {
	target    *service.TargetService
	profile   *service.ProfileService
	ingest    *service.IngestService
	project   *service.ProjectService
	apiKey    *service.AgentTokenService
	storage   *service.StorageService
	bootstrap *service.BootstrapService
}

type initServicesParams struct {
	cfg   *config.Config
	repos *repositories
	infra *infrastructure
	log   *logger.Logger
}

func initServices(ctx context.Context, p initServicesParams) (*services, error) {
	svc := &services{}

	if p.repos.Project != nil && p.repos.AccountSettings != nil {
		svc.storage = service.NewStorageService(
			p.repos.Project,
			p.repos.AccountSettings,
			&service.StorageServiceConfig{Logger: p.log},
		)
	}

	svc.target = service.NewTargetService(p.repos.Target, p.repos.Project, p.infra.collector, p.infra.configHub)
	svc.profile = service.NewProfileService(
		p.repos.Profile,
		p.repos.Target,
		p.infra.storage,
		p.infra.collector,
		&service.ProfileServiceConfig{
			Logger:         p.log,
			StorageService: svc.storage,
		},
	)
	svc.ingest = service.NewIngestService(
		p.repos.Profile,
		p.repos.Target,
		p.infra.storage,
		svc.storage,
		&service.IngestServiceConfig{
			Logger: p.log,
		},
	)

	if p.repos.Project != nil && p.repos.APIKey != nil {
		svc.bootstrap = service.NewBootstrapService(
			p.repos.Project,
			p.repos.APIKey,
			p.log,
		)

		result, err := svc.bootstrap.Bootstrap(ctx)
		if err != nil {
			return nil, err
		}

		logBootstrapResult(result, p.log)

		svc.project = service.NewProjectService(p.repos.Project, p.log)
		svc.apiKey = service.NewAgentTokenService(p.repos.APIKey, p.repos.Project, p.log)
	}

	return svc, nil
}

func logBootstrapResult(result *service.BootstrapResult, log *logger.Logger) {
	if result.CreatedNewKey {
		log.Info("========================================")
		log.Info("INITIAL AGENT TOKEN GENERATED")
		log.Info("Save this key - it will only be shown once!")
		log.Info("API Key: " + result.InitialAPIKey.PlainKey)
		log.Info("========================================")
	}
}
