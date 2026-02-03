package sqlite

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"go.uber.org/zap"
	_ "modernc.org/sqlite"

	"github.com/sorohimm/profer/server/internal/database/migrations"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/migrate"
)

type Config struct {
	Path            string
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
}

type DB struct {
	*sql.DB
	logger    *logger.Logger
	config    Config
	closeOnce sync.Once
}

func Open(ctx context.Context, cfg Config, log *logger.Logger) (*DB, error) {
	if log == nil {
		log = logger.NewNop()
	}

	dir := filepath.Dir(cfg.Path)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("sqlite: failed to create data directory: %w", err)
	}

	dsn := cfg.Path + "?_pragma=journal_mode(WAL)&_pragma=foreign_keys(ON)&_pragma=busy_timeout(10000)&_pragma=synchronous(NORMAL)"

	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, fmt.Errorf("sqlite: failed to open database: %w", err)
	}

	maxConns := cfg.MaxOpenConns
	if maxConns <= 0 {
		maxConns = 1
	}
	db.SetMaxOpenConns(maxConns)
	db.SetMaxIdleConns(maxConns)
	db.SetConnMaxLifetime(cfg.ConnMaxLifetime)

	pingCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	if err = db.PingContext(pingCtx); err != nil {
		db.Close()
		return nil, fmt.Errorf("sqlite: failed to ping: %w", err)
	}

	log.Info("sqlite: connection established",
		zap.String("path", cfg.Path),
	)

	return &DB{
		DB:     db,
		config: cfg,
		logger: log,
	}, nil
}

func (db *DB) Config() Config {
	return db.config
}

func (db *DB) HealthCheck(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		return fmt.Errorf("sqlite: ping failed: %w", err)
	}

	var result int
	if err := db.QueryRowContext(ctx, "SELECT 1").Scan(&result); err != nil {
		return fmt.Errorf("sqlite: query failed: %w", err)
	}

	return nil
}

func (db *DB) Close() error {
	var closeErr error
	db.closeOnce.Do(func() {
		db.logger.Info("sqlite: closing connection")

		defer func() {
			closeErr = db.DB.Close()
		}()

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		if _, err := db.ExecContext(ctx, "PRAGMA optimize = 0x10002"); err != nil {
			db.logger.Warn("sqlite: PRAGMA optimize failed", zap.Error(err))
		}

		if _, err := db.ExecContext(ctx, "PRAGMA wal_checkpoint(TRUNCATE)"); err != nil {
			db.logger.Warn("sqlite: WAL checkpoint failed", zap.Error(err))
		}
	})

	return closeErr
}

func (db *DB) Migrate(_ context.Context) error {
	migrator, err := migrate.New(db.DB, migrations.SQLiteFS, migrate.Config{
		TableName: "schema_migrations",
		Logger:    db.logger,
		Driver:    migrate.DriverSQLite,
		SubDir:    "sqlite",
	})
	if err != nil {
		return fmt.Errorf("sqlite: failed to create migrator: %w", err)
	}

	if err = migrator.Up(); err != nil {
		return fmt.Errorf("sqlite: migration failed: %w", err)
	}

	return nil
}
