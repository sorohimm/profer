package main

import (
	"context"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/adapters/out/collector"
	"github.com/sorohimm/profer/server/internal/adapters/out/confighub"
	"github.com/sorohimm/profer/server/internal/adapters/out/statusstore"
	"github.com/sorohimm/profer/server/internal/adapters/out/storage"
	"github.com/sorohimm/profer/server/internal/application/worker"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type infrastructure struct {
	storage     out.Storage
	collector   *collector.GRPCCollector
	statusStore out.StatusStore
	configHub   *confighub.Hub
	workerPool  *worker.Pool

	Close func()
}

type initInfraParams struct {
	cfg   *config.Config
	repos *repositories
	log   *logger.Logger
}

func initInfrastructure(ctx context.Context, p initInfraParams) (*infrastructure, error) {
	infra := &infrastructure{}
	var cleanups []func()

	profileStorage, err := storage.New(ctx, p.cfg.Storage)
	if err != nil {
		return nil, err
	}
	infra.storage = profileStorage
	p.log.Info("storage initialized", zap.String("type", p.cfg.Storage.Type))

	infra.collector = collector.NewGRPCCollector(out.CollectorConfig{
		Timeout:    2 * time.Minute,
		MaxRetries: 3,
	})
	cleanups = append(cleanups, func() {
		infra.collector.Close()
	})

	infra.statusStore = initStatusStore(p.cfg, p.log)
	cleanups = append(cleanups, func() {
		if infra.statusStore != nil {
			p.log.Info("closing status store...")
			infra.statusStore.Close()
		}
	})

	infra.configHub = confighub.New()

	infra.workerPool = worker.NewPool(
		p.repos.Target,
		p.repos.Profile,
		infra.storage,
		infra.collector,
		worker.Config{
			Concurrency:  p.cfg.Worker.Concurrency,
			LockDuration: p.cfg.Worker.LockDuration,
			PollInterval: p.cfg.Worker.PollInterval,
			InstanceID:   p.cfg.Worker.InstanceID,
		},
		p.log,
	)

	var closeOnce sync.Once
	infra.Close = func() {
		closeOnce.Do(func() {
			for i := len(cleanups) - 1; i >= 0; i-- {
				cleanups[i]()
			}
		})
	}

	return infra, nil
}

func initStatusStore(_ *config.Config, log *logger.Logger) out.StatusStore {
	localStore := statusstore.NewLocalStore(statusstore.LocalStoreConfig{
		CleanupInterval: 60 * time.Second,
	}, log)
	log.Info("status store initialized via local memory")

	return localStore
}
