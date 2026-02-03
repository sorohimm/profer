package postgres

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/database/migrations"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/migrate"
)

type Config struct {
	Host             string
	User             string
	Password         string
	Database         string
	SSLMode          string
	Port             int
	MaxConnLifetime  time.Duration
	MaxConnIdleTime  time.Duration
	StatementTimeout time.Duration
	MaxConns         int32
	MinConns         int32
}

type DB struct {
	*pgxpool.Pool
	logger    *logger.Logger
	config    Config
	closeOnce sync.Once
}

func Open(ctx context.Context, cfg Config, log *logger.Logger) (*DB, error) {
	if log == nil {
		log = logger.NewNop()
	}

	connString := buildConnString(cfg)

	poolCfg, err := pgxpool.ParseConfig(connString)
	if err != nil {
		return nil, fmt.Errorf("postgres: failed to parse config: %w", err)
	}

	poolCfg.MaxConns = cfg.MaxConns
	poolCfg.MinConns = cfg.MinConns
	poolCfg.MaxConnLifetime = cfg.MaxConnLifetime
	poolCfg.MaxConnIdleTime = cfg.MaxConnIdleTime

	pool, err := pgxpool.NewWithConfig(ctx, poolCfg)
	if err != nil {
		return nil, fmt.Errorf("postgres: failed to create pool: %w", err)
	}

	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	if err := pool.Ping(pingCtx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("postgres: failed to ping: %w", err)
	}

	log.Info("postgres: connection established",
		zap.String("host", cfg.Host),
		zap.Int("port", cfg.Port),
		zap.String("database", cfg.Database),
		zap.Int32("max_conns", cfg.MaxConns),
	)

	return &DB{
		Pool:   pool,
		config: cfg,
		logger: log,
	}, nil
}

func buildConnString(cfg Config) string {
	connStr := fmt.Sprintf(
		"host=%s port=%d user=%s password=%s dbname=%s sslmode=%s",
		cfg.Host, cfg.Port, cfg.User, cfg.Password, cfg.Database, cfg.SSLMode,
	)

	if cfg.StatementTimeout > 0 {
		connStr += fmt.Sprintf(" statement_timeout=%d", cfg.StatementTimeout.Milliseconds())
	}

	return connStr
}

func (db *DB) Config() Config {
	return db.config
}

func (db *DB) Close() error {
	db.closeOnce.Do(func() {
		stat := db.Stat()
		db.logger.Info("postgres: closing connection pool",
			zap.Int32("total_conns", stat.TotalConns()),
			zap.Int32("idle_conns", stat.IdleConns()),
			zap.Int32("acquired_conns", stat.AcquiredConns()),
		)
		db.Pool.Close()
	})
	return nil
}

func (db *DB) Migrate(_ context.Context) error {
	sqlDB := stdlib.OpenDBFromPool(db.Pool)
	defer sqlDB.Close()

	migrator, err := migrate.New(sqlDB, migrations.PostgresFS, migrate.Config{
		TableName: "schema_migrations",
		Logger:    db.logger,
		Driver:    migrate.DriverPostgres,
	})
	if err != nil {
		return fmt.Errorf("postgres: failed to create migrator: %w", err)
	}
	defer migrator.Close()

	if err = migrator.Up(); err != nil {
		return fmt.Errorf("postgres: migration failed: %w", err)
	}

	return nil
}
