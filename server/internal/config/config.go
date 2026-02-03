package config

import (
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/sorohimm/profer/server/pkg/env"
)

type StorageMode string

const (
	StorageModeLite     StorageMode = "lite"
	StorageModePostgres StorageMode = "postgres"
)

type Config struct {
	Agent    AgentConfig
	Mode     StorageMode
	SQLite   SQLiteConfig
	Storage  StorageConfig
	CORS     CORSConfig
	Server   ServerConfig
	Worker   WorkerConfig
	Database DatabaseConfig
	GRPC     GRPCConfig
	Ingest   IngestConfig
}

type SQLiteConfig struct {
	Path string
}

type ServerConfig struct {
	Host         string
	Port         int
	ReadTimeout  time.Duration
	WriteTimeout time.Duration
}

type AgentConfig struct {
	ServerURL   string
	Token       string
	ServiceName string
	Enabled     bool
}

type DatabaseConfig struct {
	Host         string
	User         string
	Password     string
	Database     string
	SSLMode      string
	Port         int
	MaxOpenConns int
	MaxIdleConns int
	MaxLifetime  time.Duration
}

type StorageConfig struct {
	Type            string
	BasePath        string
	Bucket          string
	Region          string
	Endpoint        string
	AccessKeyID     string
	SecretAccessKey string
	UsePathStyle    bool
}

type WorkerConfig struct {
	InstanceID   string
	Concurrency  int
	LockDuration time.Duration
	PollInterval time.Duration
}

type CORSConfig struct {
	AllowedOrigins   []string
	AllowCredentials bool
}

type IngestConfig struct {
	Enabled bool
}

type GRPCConfig struct {
	Port             int
	MaxRecvMsgSize   int
	MaxSendMsgSize   int
	EnableReflection bool
}

func Load() *Config {
	_ = env.Load()

	mode := StorageMode(getEnv("STORAGE_MODE", ""))
	if mode == "" {
		if os.Getenv("DB_HOST") != "" {
			mode = StorageModePostgres
		} else {
			mode = StorageModeLite
		}
	}

	return &Config{
		Mode: mode,
		Server: ServerConfig{
			Host:         getEnv("SERVER_HOST", "0.0.0.0"),
			Port:         getEnvInt("SERVER_PORT", 8080),
			ReadTimeout:  getEnvDuration("SERVER_READ_TIMEOUT", 30*time.Second),
			WriteTimeout: getEnvDuration("SERVER_WRITE_TIMEOUT", 30*time.Second),
		},
		Agent: AgentConfig{
			Enabled:     getEnvBool("AGENT_ENABLED", false),
			ServerURL:   getEnv("AGENT_SERVER_URL", "localhost:9090"),
			Token:       getEnv("AGENT_TOKEN", ""),
			ServiceName: getEnv("AGENT_SERVICE_NAME", "profer-server"),
		},
		Database: DatabaseConfig{
			Host:         getEnv("DB_HOST", "localhost"),
			Port:         getEnvInt("DB_PORT", 5432),
			User:         getEnv("DB_USER", "profer"),
			Password:     getEnv("DB_PASSWORD", "profer"),
			Database:     getEnv("DB_NAME", "profer"),
			SSLMode:      getEnv("DB_SSLMODE", "disable"),
			MaxOpenConns: getEnvInt("DB_MAX_OPEN_CONNS", 25),
			MaxIdleConns: getEnvInt("DB_MAX_IDLE_CONNS", 5),
			MaxLifetime:  getEnvDuration("DB_MAX_LIFETIME", 5*time.Minute),
		},
		SQLite: SQLiteConfig{
			Path: getEnv("SQLITE_PATH", "./data/profer.db"),
		},
		Storage: StorageConfig{
			Type:            getEnv("STORAGE_TYPE", "filesystem"),
			BasePath:        getEnv("STORAGE_PATH", "./data/profiles"),
			Bucket:          getEnv("S3_BUCKET", ""),
			Region:          getEnv("S3_REGION", "us-east-1"),
			Endpoint:        getEnv("S3_ENDPOINT", ""),
			AccessKeyID:     getEnv("S3_ACCESS_KEY_ID", ""),
			SecretAccessKey: getEnv("S3_SECRET_ACCESS_KEY", ""),
			UsePathStyle:    getEnvBool("S3_USE_PATH_STYLE", false),
		},
		Worker: WorkerConfig{
			Concurrency:  getEnvInt("PROFER_WORKER_CONCURRENCY", 10),
			LockDuration: getEnvDuration("PROFER_WORKER_LOCK_DURATION", 2*time.Minute),
			PollInterval: getEnvDuration("PROFER_WORKER_POLL_INTERVAL", 5*time.Second),
			InstanceID:   getEnv("PROFER_WORKER_INSTANCE_ID", ""),
		},
		CORS: CORSConfig{
			AllowedOrigins:   getEnvSlice("CORS_ALLOWED_ORIGINS", []string{}),
			AllowCredentials: getEnvBool("CORS_ALLOW_CREDENTIALS", false),
		},
		Ingest: IngestConfig{
			Enabled: getEnvBool("INGEST_ENABLED", true),
		},
		GRPC: GRPCConfig{
			Port:             getEnvInt("GRPC_PORT", 9090),
			MaxRecvMsgSize:   getEnvInt("GRPC_MAX_RECV_MSG_SIZE", 64*1024*1024),
			MaxSendMsgSize:   getEnvInt("GRPC_MAX_SEND_MSG_SIZE", 64*1024*1024),
			EnableReflection: getEnvBool("GRPC_ENABLE_REFLECTION", true),
		},
	}
}

func (c *Config) IsLiteMode() bool {
	return c.Mode == StorageModeLite
}

func (c *Config) IsPostgresMode() bool {
	return c.Mode == StorageModePostgres
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}

func getEnvBool(key string, defaultValue bool) bool {
	if value := os.Getenv(key); value != "" {
		if boolValue, err := strconv.ParseBool(value); err == nil {
			return boolValue
		}
	}
	return defaultValue
}

func getEnvDuration(key string, defaultValue time.Duration) time.Duration {
	if value := os.Getenv(key); value != "" {
		if duration, err := time.ParseDuration(value); err == nil {
			return duration
		}
	}
	return defaultValue
}

func getEnvSlice(key string, defaultValue []string) []string {
	if value := os.Getenv(key); value != "" {
		return strings.Split(value, ",")
	}
	return defaultValue
}
