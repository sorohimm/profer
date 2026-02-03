package migrate

import (
	"database/sql"
	"errors"
	"fmt"
	"io/fs"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/database"
	"github.com/golang-migrate/migrate/v4/database/postgres"
	"github.com/golang-migrate/migrate/v4/database/sqlite3"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/pkg/logger"
)

type DriverType string

const (
	DriverPostgres DriverType = "postgres"
	DriverSQLite   DriverType = "sqlite"
)

type Migrator struct {
	db        *sql.DB
	migrate   *migrate.Migrate
	logger    *logger.Logger
	tableName string
}

type Config struct {
	Logger    *logger.Logger
	TableName string
	Driver    DriverType
	SubDir    string
}

func New(db *sql.DB, migrations fs.FS, cfg Config) (*Migrator, error) {
	if cfg.TableName == "" {
		cfg.TableName = "schema_migrations"
	}
	if cfg.Logger == nil {
		cfg.Logger = logger.NewNop()
	}
	if cfg.Driver == "" {
		cfg.Driver = DriverPostgres
	}

	sourceDir := "."
	if cfg.SubDir != "" {
		sourceDir = cfg.SubDir
	}

	source, err := iofs.New(migrations, sourceDir)
	if err != nil {
		return nil, fmt.Errorf("migrate: failed to create source: %w", err)
	}

	var driver database.Driver
	var driverName string

	switch cfg.Driver {
	case DriverPostgres:
		driver, err = postgres.WithInstance(db, &postgres.Config{
			MigrationsTable: cfg.TableName,
		})
		driverName = "postgres"
	case DriverSQLite:
		driver, err = sqlite3.WithInstance(db, &sqlite3.Config{
			MigrationsTable: cfg.TableName,
		})
		driverName = "sqlite3"
	default:
		return nil, fmt.Errorf("migrate: unsupported driver: %s", cfg.Driver)
	}

	if err != nil {
		return nil, fmt.Errorf("migrate: failed to create driver: %w", err)
	}

	m, err := migrate.NewWithInstance("iofs", source, driverName, driver)
	if err != nil {
		return nil, fmt.Errorf("migrate: failed to create migrator: %w", err)
	}

	return &Migrator{
		db:        db,
		migrate:   m,
		logger:    cfg.Logger,
		tableName: cfg.TableName,
	}, nil
}

func (m *Migrator) Up() error {
	m.logger.Info("migrate: running migrations")

	err := m.migrate.Up()
	if err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("migrate: failed to apply migrations: %w", err)
	}

	if errors.Is(err, migrate.ErrNoChange) {
		m.logger.Info("migrate: no new migrations to apply")
	} else {
		m.logger.Info("migrate: migrations applied successfully")
	}

	return nil
}

func (m *Migrator) Down() error {
	m.logger.Warn("migrate: rolling back all migrations")

	err := m.migrate.Down()
	if err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("migrate: failed to rollback migrations: %w", err)
	}

	return nil
}

func (m *Migrator) Steps(n int) error {
	if n > 0 {
		m.logger.Info("migrate: applying migrations", zap.Int("steps", n))
	} else {
		m.logger.Warn("migrate: rolling back migrations", zap.Int("steps", -n))
	}

	err := m.migrate.Steps(n)
	if err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("migrate: failed to apply steps: %w", err)
	}

	return nil
}

func (m *Migrator) Version() (uint, bool, error) {
	version, dirty, err := m.migrate.Version()
	if errors.Is(err, migrate.ErrNilVersion) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("migrate: failed to get version: %w", err)
	}
	return version, dirty, nil
}

func (m *Migrator) Force(version int) error {
	m.logger.Warn("migrate: forcing version", zap.Int("version", version))
	return m.migrate.Force(version)
}

func (m *Migrator) Close() error {
	sourceErr, dbErr := m.migrate.Close()
	if sourceErr != nil {
		return fmt.Errorf("migrate: failed to close source: %w", sourceErr)
	}
	if dbErr != nil {
		return fmt.Errorf("migrate: failed to close database: %w", dbErr)
	}
	return nil
}
