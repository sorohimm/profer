package storage

import (
	"context"
	"fmt"

	"github.com/sorohimm/profer/server/internal/adapters/out/filesystem"
	"github.com/sorohimm/profer/server/internal/adapters/out/s3"
	"github.com/sorohimm/profer/server/internal/config"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

const (
	TypeFilesystem = "filesystem"
	TypeS3         = "s3"
)

func New(ctx context.Context, cfg config.StorageConfig) (out.Storage, error) {
	switch cfg.Type {
	case TypeFilesystem, "":
		return filesystem.NewStorage(cfg.BasePath)
	case TypeS3:
		return s3.NewStorage(ctx, s3.Config{
			Bucket:          cfg.Bucket,
			Region:          cfg.Region,
			Endpoint:        cfg.Endpoint,
			AccessKeyID:     cfg.AccessKeyID,
			SecretAccessKey: cfg.SecretAccessKey,
			UsePathStyle:    cfg.UsePathStyle,
		})
	default:
		return nil, fmt.Errorf("unknown storage type: %s", cfg.Type)
	}
}
