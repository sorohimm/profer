package out

import (
	"context"
	"io"
)

type Storage interface {
	Store(ctx context.Context, key string, data []byte) (string, error)
	StoreStream(ctx context.Context, key string, reader io.Reader, size int64) (string, error)
	Retrieve(ctx context.Context, key string) ([]byte, error)
	RetrieveStream(ctx context.Context, key string) (io.ReadCloser, error)
	Delete(ctx context.Context, key string) error
	Exists(ctx context.Context, key string) (bool, error)
	GetURL(ctx context.Context, key string) (string, error)
}

type StorageConfig struct {
	Type     string
	BasePath string
	Bucket   string
	Region   string
	Endpoint string
}
