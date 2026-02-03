package entity

import (
	"errors"
	"fmt"
)

var (
	ErrInvalidTargetName  = errors.New("target name cannot be empty")
	ErrInvalidTargetURL   = errors.New("target URL cannot be empty for pull mode")
	ErrInvalidTargetMode  = errors.New("target mode must be 'pull' or 'push'")
	ErrInvalidInterval    = errors.New("interval must be at least 1 second")
	ErrInvalidCPURate     = errors.New("CPU profile rate must be between 1 and 500 Hz")
	ErrInvalidCPUDuration = errors.New(
		"CPU profile duration must be between 1 second and 5 minutes",
	)
	ErrInvalidScrapeTimeout = errors.New("scrape timeout must be at least 1 second")
	ErrInvalidRetentionDays = errors.New("retention days must be at least 1")
	ErrTargetNotFound       = errors.New("target not found")
	ErrTargetDeleted        = errors.New("target has been deleted")
	ErrTargetExists         = errors.New("target already exists")
	ErrNoCodeConfig         = errors.New("no SDK config available to reset to")

	ErrProfileNotFound     = errors.New("profile not found")
	ErrInvalidProfileData  = errors.New("invalid profile data")
	ErrProfileTypeMismatch = errors.New("profile types must match for comparison")

	ErrCollectionFailed  = errors.New("failed to collect profile")
	ErrCollectionTimeout = errors.New("profile collection timed out")

	ErrStorageFailed = errors.New("failed to store profile")
	ErrReadFailed    = errors.New("failed to read profile")

	ErrProjectNotFound    = errors.New("project not found")
	ErrProjectExists      = errors.New("project already exists")
	ErrInvalidProjectName = errors.New("project name cannot be empty")
	ErrInvalidProjectSlug = errors.New("project slug cannot be empty")

	ErrAPIKeyNotFound         = errors.New("api key not found")
	ErrAPIKeyExpired          = errors.New("api key has expired")
	ErrAPIKeyRevoked          = errors.New("api key has been revoked")
	ErrAPIKeyInvalid          = errors.New("invalid api key")
	ErrInvalidAPIKeyProjectID = errors.New("api key project ID cannot be empty")
	ErrInvalidTokenName       = errors.New("token name cannot be empty")
	ErrInvalidAPIKeyHash      = errors.New("api key hash cannot be empty")

	ErrProjectStorageLimitExceeded = errors.New("project storage limit exceeded")
	ErrAccountStorageLimitExceeded = errors.New("account storage quota reached")
	ErrAccountSettingsNotFound     = errors.New("account settings not found")
)

type DomainError struct {
	Kind    error
	Err     error
	Context map[string]any
	Op      string
}

func (e *DomainError) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s: %v", e.Op, e.Kind.Error(), e.Err)
	}
	return fmt.Sprintf("%s: %s", e.Op, e.Kind.Error())
}

func (e *DomainError) Unwrap() error {
	return e.Kind
}

func (e *DomainError) Is(target error) bool {
	return errors.Is(e.Kind, target)
}

func (e *DomainError) Cause() error {
	return e.Err
}

func NewDomainError(op string, kind error, err error) *DomainError {
	return &DomainError{
		Op:   op,
		Kind: kind,
		Err:  err,
	}
}

func (e *DomainError) WithContext(key string, value any) *DomainError {
	if e.Context == nil {
		e.Context = make(map[string]any)
	}
	e.Context[key] = value
	return e
}

func WrapTargetNotFound(op string, id string, err error) error {
	return NewDomainError(op, ErrTargetNotFound, err).WithContext("target_id", id)
}

func WrapProfileNotFound(op string, id string, err error) error {
	return NewDomainError(op, ErrProfileNotFound, err).WithContext("profile_id", id)
}

func WrapCollectionFailed(op string, targetID string, err error) error {
	return NewDomainError(op, ErrCollectionFailed, err).WithContext("target_id", targetID)
}

func WrapStorageFailed(op string, key string, err error) error {
	return NewDomainError(op, ErrStorageFailed, err).WithContext("storage_key", key)
}

func WrapReadFailed(op string, key string, err error) error {
	return NewDomainError(op, ErrReadFailed, err).WithContext("storage_key", key)
}

func IsNotFound(err error) bool {
	return errors.Is(err, ErrTargetNotFound) || errors.Is(err, ErrProfileNotFound)
}

func IsValidationError(err error) bool {
	return errors.Is(err, ErrInvalidTargetName) ||
		errors.Is(err, ErrInvalidTargetURL) ||
		errors.Is(err, ErrInvalidTargetMode) ||
		errors.Is(err, ErrInvalidInterval) ||
		errors.Is(err, ErrInvalidCPURate) ||
		errors.Is(err, ErrInvalidCPUDuration) ||
		errors.Is(err, ErrInvalidScrapeTimeout) ||
		errors.Is(err, ErrInvalidRetentionDays) ||
		errors.Is(err, ErrInvalidProfileData) ||
		errors.Is(err, ErrProfileTypeMismatch)
}

func IsConflictError(err error) bool {
	return errors.Is(err, ErrTargetExists)
}

func IsStorageLimitError(err error) bool {
	return errors.Is(err, ErrProjectStorageLimitExceeded) ||
		errors.Is(err, ErrAccountStorageLimitExceeded)
}

func WrapProjectStorageLimitExceeded(
	op string,
	projectID string,
	used, limit, fileSize int64,
) error {
	return NewDomainError(op, ErrProjectStorageLimitExceeded, nil).
		WithContext("project_id", projectID).
		WithContext("used_bytes", used).
		WithContext("limit_bytes", limit).
		WithContext("file_size", fileSize)
}

func WrapAccountStorageLimitExceeded(op string, used, limit, fileSize int64) error {
	return NewDomainError(op, ErrAccountStorageLimitExceeded, nil).
		WithContext("used_bytes", used).
		WithContext("limit_bytes", limit).
		WithContext("file_size", fileSize)
}
