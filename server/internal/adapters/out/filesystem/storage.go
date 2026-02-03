package filesystem

import (
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/sorohimm/profer/server/internal/ports/out"
)

type Storage struct {
	basePath string
}

func NewStorage(basePath string) (*Storage, error) {
	absPath, err := filepath.Abs(basePath)
	if err != nil {
		return nil, fmt.Errorf("failed to resolve storage path: %w", err)
	}

	if err := os.MkdirAll(absPath, 0o755); err != nil { //nolint:gosec
		return nil, fmt.Errorf("failed to create storage directory: %w", err)
	}

	return &Storage{basePath: absPath}, nil
}

var _ out.Storage = (*Storage)(nil)

func (s *Storage) validateKey(key string) (string, error) {
	if key == "" {
		return "", fmt.Errorf("storage key cannot be empty")
	}

	if strings.ContainsRune(key, 0) {
		return "", fmt.Errorf("storage key contains invalid characters")
	}

	cleanKey := filepath.Clean(key)

	if filepath.IsAbs(cleanKey) {
		return "", fmt.Errorf("storage key cannot be an absolute path")
	}

	if strings.HasPrefix(cleanKey, "..") {
		return "", fmt.Errorf("storage key cannot traverse parent directories")
	}

	fullPath := filepath.Join(s.basePath, cleanKey)

	absFullPath, err := filepath.Abs(fullPath)
	if err != nil {
		return "", fmt.Errorf("failed to resolve path: %w", err)
	}

	baseWithSep := s.basePath
	if !strings.HasSuffix(baseWithSep, string(filepath.Separator)) {
		baseWithSep += string(filepath.Separator)
	}

	if !strings.HasPrefix(absFullPath, baseWithSep) && absFullPath != s.basePath {
		return "", fmt.Errorf("storage key would escape base directory")
	}

	return absFullPath, nil
}

func (s *Storage) Store(ctx context.Context, key string, data []byte) (string, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return "", fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return "", ctx.Err()
	}

	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0o755); err != nil { //nolint:gosec // G301: 0755 is intentional for directories
		return "", fmt.Errorf("failed to create directory: %w", err)
	}

	tempFile, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return "", fmt.Errorf("failed to create temp file: %w", err)
	}
	tempPath := tempFile.Name()

	success := false
	defer func() {
		if !success {
			os.Remove(tempPath) //nolint:gosec
		}
	}()

	if _, err := tempFile.Write(data); err != nil {
		tempFile.Close() //nolint:gosec
		return "", fmt.Errorf("failed to write file: %w", err)
	}

	if err := tempFile.Close(); err != nil {
		return "", fmt.Errorf("failed to close file: %w", err)
	}

	if err := os.Rename(tempPath, fullPath); err != nil {
		return "", fmt.Errorf("failed to finalize file: %w", err)
	}

	success = true
	return key, nil
}

func (s *Storage) StoreStream(
	ctx context.Context,
	key string,
	reader io.Reader,
	size int64,
) (string, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return "", fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return "", ctx.Err()
	}

	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0o755); err != nil { //nolint:gosec // G301: 0755 is intentional for directories
		return "", fmt.Errorf("failed to create directory: %w", err)
	}

	tempFile, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return "", fmt.Errorf("failed to create temp file: %w", err)
	}
	tempPath := tempFile.Name()

	success := false
	defer func() {
		if !success {
			tempFile.Close()    //nolint:gosec // G104: errors from cleanup are non-fatal
			os.Remove(tempPath) //nolint:gosec // G104: errors from cleanup are non-fatal
		}
	}()

	written, err := copyWithContext(ctx, tempFile, reader)
	if err != nil {
		return "", fmt.Errorf("failed to write file: %w", err)
	}

	if size > 0 && written != size {
		return "", fmt.Errorf("size mismatch: expected %d, got %d", size, written)
	}

	if err := tempFile.Close(); err != nil {
		return "", fmt.Errorf("failed to close file: %w", err)
	}

	if err := os.Rename(tempPath, fullPath); err != nil {
		return "", fmt.Errorf("failed to finalize file: %w", err)
	}

	success = true
	return key, nil
}

func copyWithContext(ctx context.Context, dst io.Writer, src io.Reader) (int64, error) {
	buf := make([]byte, 32*1024)
	var written int64

	for {
		select {
		case <-ctx.Done():
			return written, ctx.Err()
		default:
		}

		nr, readErr := src.Read(buf)
		if nr > 0 {
			nw, writeErr := dst.Write(buf[:nr])
			if nw > 0 {
				written += int64(nw)
			}
			if writeErr != nil {
				return written, writeErr
			}
			if nr != nw {
				return written, io.ErrShortWrite
			}
		}
		if readErr != nil {
			if readErr == io.EOF {
				return written, nil
			}
			return written, readErr
		}
	}
}

func (s *Storage) Retrieve(ctx context.Context, key string) ([]byte, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return nil, fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return nil, ctx.Err()
	}

	data, err := os.ReadFile(fullPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, fmt.Errorf("file not found: %s", key)
		}
		return nil, fmt.Errorf("failed to read file: %w", err)
	}

	return data, nil
}

func (s *Storage) RetrieveStream(ctx context.Context, key string) (io.ReadCloser, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return nil, fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return nil, ctx.Err()
	}

	file, err := os.Open(fullPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, fmt.Errorf("file not found: %s", key)
		}
		return nil, fmt.Errorf("failed to open file: %w", err)
	}

	return file, nil
}

func (s *Storage) Delete(ctx context.Context, key string) error {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return ctx.Err()
	}

	if err := os.Remove(fullPath); err != nil && !os.IsNotExist(err) {
		return fmt.Errorf("failed to delete file: %w", err)
	}

	return nil
}

func (s *Storage) Exists(ctx context.Context, key string) (bool, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return false, fmt.Errorf("invalid storage key: %w", err)
	}

	if ctx.Err() != nil {
		return false, ctx.Err()
	}

	_, err = os.Stat(fullPath)
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, fmt.Errorf("failed to check file: %w", err)
	}

	return true, nil
}

func (s *Storage) GetURL(_ context.Context, key string) (string, error) {
	fullPath, err := s.validateKey(key)
	if err != nil {
		return "", fmt.Errorf("invalid storage key: %w", err)
	}

	return "file://" + fullPath, nil
}

func (s *Storage) GetBasePath() string {
	return s.basePath
}
