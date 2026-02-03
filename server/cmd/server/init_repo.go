package main

import (
	"context"
	"fmt"
	"sync"
	"time"

	"go.uber.org/zap"

	pgOut "github.com/sorohimm/profer/server/internal/adapters/out/postgres"
	sqliteOut "github.com/sorohimm/profer/server/internal/adapters/out/sqlite"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/internal/database/postgres"
	"github.com/sorohimm/profer/server/internal/database/sqlite"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type repositories struct {
	Target            out.TargetRepository
	Profile           out.ProfileRepository
	Project           out.ProjectRepository
	APIKey            out.AgentTokenRepository
	AccountSettings   out.AccountSettingsRepository
	DashboardSettings out.DashboardSettingsRepository
	Close             func() error
}

func initRepositories(
	ctx context.Context,
	cfg *config.Config,
	log *logger.Logger,
) (*repositories, error) {
	if cfg.IsLiteMode() {
		return initSQLite(ctx, cfg, log)
	}
	return initPostgres(ctx, cfg, log)
}

func initSQLite(
	ctx context.Context,
	cfg *config.Config,
	log *logger.Logger,
) (*repositories, error) {
	log.Info("initializing Lite mode with SQLite", zap.String("path", cfg.SQLite.Path))

	db, err := sqlite.Open(ctx, sqlite.Config{
		Path: cfg.SQLite.Path,
	}, log)
	if err != nil {
		return nil, fmt.Errorf("failed to open SQLite database: %w", err)
	}

	if err := db.Migrate(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("failed to run SQLite migrations: %w", err)
	}

	var closeOnce sync.Once
	return &repositories{
		Target:            sqliteOut.NewTargetRepository(db.DB),
		Profile:           sqliteOut.NewProfileRepository(db.DB),
		Project:           sqliteOut.NewProjectRepository(db.DB),
		APIKey:            sqliteOut.NewTokenRepository(db.DB),
		AccountSettings:   sqliteOut.NewAccountSettingsRepository(db.DB),
		DashboardSettings: sqliteOut.NewDashboardSettingsRepository(db.DB),
		Close: func() error {
			var closeErr error
			closeOnce.Do(func() {
				log.Info("closing SQLite connection")
				if err := db.Close(); err != nil {
					log.Error("SQLite close error", zap.Error(err))
					closeErr = err
				}
			})
			return closeErr
		},
	}, nil
}

func initPostgres(
	ctx context.Context,
	cfg *config.Config,
	log *logger.Logger,
) (*repositories, error) {
	log.Info("initializing Postgres mode")

	db, err := postgres.Open(ctx, postgres.Config{
		Host:             cfg.Database.Host,
		Port:             cfg.Database.Port,
		User:             cfg.Database.User,
		Password:         cfg.Database.Password,
		Database:         cfg.Database.Database,
		SSLMode:          cfg.Database.SSLMode,
		MaxConns:         int32(cfg.Database.MaxOpenConns),
		MinConns:         int32(cfg.Database.MaxIdleConns),
		MaxConnLifetime:  cfg.Database.MaxLifetime,
		MaxConnIdleTime:  5 * time.Minute,
		StatementTimeout: 30 * time.Second,
	}, log)
	if err != nil {
		return nil, fmt.Errorf("failed to connect to PostgreSQL: %w", err)
	}

	if err := db.Migrate(ctx); err != nil {
		db.Close()
		return nil, fmt.Errorf("failed to run PostgreSQL migrations: %w", err)
	}

	var closeOnce sync.Once
	return &repositories{
		Target:            pgOut.NewTargetRepository(db.Pool),
		Profile:           pgOut.NewProfileRepository(db.Pool),
		Project:           pgOut.NewProjectRepository(db.Pool),
		APIKey:            pgOut.NewAgentTokenRepository(db.Pool),
		AccountSettings:   pgOut.NewAccountSettingsRepository(db.Pool),
		DashboardSettings: pgOut.NewDashboardSettingsRepository(db.Pool),
		Close: func() error {
			var closeErr error
			closeOnce.Do(func() {
				log.Info("closing PostgreSQL connection")
				if err := db.Close(); err != nil {
					log.Error("PostgreSQL close error", zap.Error(err))
					closeErr = err
				}
			})
			return closeErr
		},
	}, nil
}
