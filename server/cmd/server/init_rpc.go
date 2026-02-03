package main

import (
	grpchandler "github.com/sorohimm/profer/server/internal/adapters/in/grpc"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/pkg/logger"
)

func initGRPCServer(
	cfg *config.Config,
	svc *services,
	repos *repositories,
	infra *infrastructure,
	log *logger.Logger,
) *grpchandler.Server {
	if !cfg.Ingest.Enabled || repos.APIKey == nil {
		return nil
	}

	return grpchandler.NewServer(
		svc.ingest,
		repos.APIKey,
		repos.Target,
		infra.statusStore,
		infra.configHub,
		grpchandler.ServerConfig{
			Port:             cfg.GRPC.Port,
			MaxRecvMsgSize:   cfg.GRPC.MaxRecvMsgSize,
			MaxSendMsgSize:   cfg.GRPC.MaxSendMsgSize,
			EnableReflection: cfg.GRPC.EnableReflection,
		},
		log,
	)
}
