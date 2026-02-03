package main

import (
	"context"
	"errors"
	"fmt"
	stdLog "log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"go.uber.org/zap"

	"github.com/sorohimm/profer/agent"
	root "github.com/sorohimm/profer/server"
	grpchandler "github.com/sorohimm/profer/server/internal/adapters/in/grpc"
	httpIn "github.com/sorohimm/profer/server/internal/adapters/in/http"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/pkg/logger"
)

func main() {
	if err := run(); err != nil {
		stdLog.Fatalf("server error: %v\n", err)
	}
}

func run() error {
	cfg := config.Load()

	log, err := initLogger(cfg)
	if err != nil {
		return fmt.Errorf("failed to create logger: %w", err)
	}
	defer func() { _ = log.Sync() }()

	log.Info("starting profer server",
		zap.String("host", cfg.Server.Host),
		zap.Int("port", cfg.Server.Port),
		zap.String("mode", string(cfg.Mode)),
		zap.String("version", "1.0.0"),
	)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	repos, err := initRepositories(ctx, cfg, log)
	if err != nil {
		return err
	}

	infra, err := initInfrastructure(ctx, initInfraParams{
		cfg:   cfg,
		repos: repos,
		log:   log,
	})
	if err != nil {
		_ = repos.Close()
		return fmt.Errorf("failed to initialize infrastructure: %w", err)
	}

	svc, err := initServices(ctx, initServicesParams{
		cfg:   cfg,
		repos: repos,
		infra: infra,
		log:   log,
	})
	if err != nil {
		return fmt.Errorf("failed to initialize services: %w", err)
	}

	infra.workerPool.Start(ctx)

	grpcServer := initGRPCServer(cfg, svc, repos, infra, log)
	if grpcServer != nil {
		go func() {
			if err := grpcServer.Start(); err != nil {
				log.Error("gRPC server error", zap.Error(err))
			}
		}()
	}

	routerCfg, err := httpIn.NewRouterConfigBuilder().
		WithServices(httpIn.ServicesConfig{
			Target:            svc.target,
			Profile:           svc.profile,
			Project:           svc.project,
			AgentToken:        svc.apiKey,
			Storage:           svc.storage,
			StatusStore:       infra.statusStore,
			DashboardSettings: repos.DashboardSettings,
		}).
		WithSettings(httpIn.SettingsConfig{
			AllowedOrigins:   cfg.CORS.AllowedOrigins,
			AllowCredentials: cfg.CORS.AllowCredentials,
			EnableIngest:     cfg.Ingest.Enabled,
			StorageMode:      cfg.Mode,
		}).
		WithLogger(log).
		Build()
	if err != nil {
		return fmt.Errorf("failed to build router config: %w", err)
	}

	rt := httpIn.NewRouter(routerCfg, root.StaticFS)
	if err := rt.Start(ctx); err != nil {
		log.Warn("failed to start WebSocket handler", zap.Error(err))
	} else {
		log.Info("WebSocket handler started")
	}

	server := &http.Server{
		Addr:         fmt.Sprintf("%s:%d", cfg.Server.Host, cfg.Server.Port),
		Handler:      rt.Handler(),
		ReadTimeout:  cfg.Server.ReadTimeout,
		WriteTimeout: cfg.Server.WriteTimeout,
		IdleTimeout:  120 * time.Second,
	}

	serverErrors := make(chan error, 1)
	go func() {
		log.Info("HTTP server listening", zap.String("addr", server.Addr))
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErrors <- err
		}
	}()

	var profiler *agent.Agent
	defer func() {
		if profiler != nil {
			profiler.Stop()
		}
		infra.workerPool.Stop()
		infra.Close()
		_ = repos.Close()
	}()
	if cfg.Agent.Enabled {
		profiler = initAgent(cfg, log)
		if profiler != nil {
			profiler.Start()
			log.Info("profiling agent started",
				zap.String("server_url", cfg.Agent.ServerURL),
				zap.String("service_name", cfg.Agent.ServiceName),
			)
		}
	}

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	select {
	case err := <-serverErrors:
		return fmt.Errorf("HTTP server error: %w", err)
	case sig := <-quit:
		log.Info("received shutdown signal", zap.String("signal", sig.String()))
	}

	return shutdown(cancel, server, grpcServer, infra, repos, profiler, log)
}

func initLogger(cfg *config.Config) (*logger.Logger, error) {
	var logCfg logger.Config
	if cfg.Server.Host == "localhost" || os.Getenv("ENV") == "development" {
		logCfg = logger.DevelopmentConfig()
	} else {
		logCfg = logger.DefaultConfig()
	}
	return logger.New(logCfg)
}

func initAgent(cfg *config.Config, log *logger.Logger) *agent.Agent {
	if cfg.Agent.Token == "" {
		log.Warn("agent token not configured, skipping self-profiling")
		return nil
	}

	agentCfg := &agent.Config{
		Base: agent.BaseConfig{
			ServiceName: cfg.Agent.ServiceName,
			Profiles: map[agent.ProfileType]agent.ProfileSettings{
				agent.ProfileTypeCPU: {
					Interval: 60 * time.Second,
					Duration: 10 * time.Second,
					Rate:     100,
				},
				agent.ProfileTypeHeap: {
					Interval:          60 * time.Second,
					Rate:              524288,
					ForceGCBeforeHeap: true,
				},
				agent.ProfileTypeGoroutine: {
					Interval: 60 * time.Second,
				},
				agent.ProfileTypeBlock: {
					Interval: 60 * time.Second,
					Rate:     1,
				},
			},
			Labels: map[string]string{
				"component": "server",
			},
			OnError: func(err error) {
				log.Warn("profiling agent error", zap.Error(err))
			},
			Enabled: true,
		},
		Push: &agent.PushConfig{
			ServerURL: cfg.Agent.ServerURL,
			Token:     cfg.Agent.Token,
			UseStream: true,
			Heartbeat: agent.HeartbeatConfig{
				Enabled:  true,
				Interval: 30 * time.Second,
			},
		},
	}

	profiler, err := agent.New(agentCfg)
	if err != nil {
		log.Error("failed to create profiling agent", zap.Error(err))
		return nil
	}

	return profiler
}

func shutdown(
	cancel context.CancelFunc,
	server *http.Server,
	grpcServer *grpchandler.Server,
	infra *infrastructure,
	repos *repositories,
	profiler *agent.Agent,
	log *logger.Logger,
) error {
	log.Info("initiating graceful shutdown...")
	var shutdownErr error

	log.Info("stopping network listeners...")
	listenCtx, listenCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer listenCancel()

	if grpcServer != nil {
		log.Info("shutting down gRPC server...")
		grpcServer.Stop(listenCtx)
	}

	log.Info("shutting down HTTP server...")
	if err := server.Shutdown(listenCtx); err != nil {
		log.Error("HTTP server shutdown error", zap.Error(err))
		_ = server.Close()
		shutdownErr = fmt.Errorf("server shutdown failed: %w", err)
	}

	log.Info("cancelling root context...")
	cancel()

	log.Info("draining in-flight tasks...")
	infra.workerPool.Stop()

	stats := infra.workerPool.Stats()
	log.Info("worker pool stopped",
		zap.String("instance_id", stats.InstanceID),
		zap.Int64("jobs_processed", stats.JobsProcessed),
		zap.Int64("jobs_failed", stats.JobsFailed),
	)

	log.Info("closing resources...")
	if profiler != nil {
		log.Info("stopping profiling agent...")
		profiler.Stop()
	}

	log.Info("closing infrastructure...")
	infra.Close()

	log.Info("closing database...")
	if err := repos.Close(); err != nil {
		log.Error("database close error", zap.Error(err))
		if shutdownErr == nil {
			shutdownErr = fmt.Errorf("database close failed: %w", err)
		}
	}

	log.Info("shutdown complete")
	return shutdownErr
}
