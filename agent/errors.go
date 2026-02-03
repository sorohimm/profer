package agent

import (
	"errors"
	"fmt"
	"log"
	"strings"
)

var (
	ErrServiceNameRequired        = errors.New("agent: service name is required")
	ErrNoProfilesConfigured       = errors.New("agent: at least one profile type is required")
	ErrNoModeConfigured           = errors.New("agent: at least one of push or pull mode must be configured")
	ErrBothModesConfigured        = errors.New("agent: cannot specify both Push and Pull at the same time")
	ErrServerURLRequired          = errors.New("agent: server URL is required for push mode")
	ErrTokenRequired              = errors.New("agent: token is required for pull mode")
	ErrInvalidCPUProfileRate      = errors.New("agent: CPU profile rate must be between 1 and 1000 Hz")
	ErrInvalidProfileInterval     = errors.New("agent: profile interval must be at least 1 second")
	ErrInvalidCPUDuration         = errors.New("agent: CPU profile duration must be at least 1 second")
	ErrCPUDurationExceedsInterval = errors.New("agent: CPU profile duration must be less than interval")
	ErrInvalidPort                = errors.New("agent: port must be between 1 and 65535")
)

var (
	ErrCPUProfileInProgress = errors.New("agent: CPU profile already in progress")
	ErrTargetDeleted        = errors.New("agent: target deleted by server")
	ErrNotConnected         = errors.New("agent: not connected to server")
	ErrAgentNotRunning      = errors.New("agent: agent is not running")
	ErrUnauthorized         = errors.New("agent: invalid or missing API token")
)

type ValidationError struct {
	Field   string
	Value   string
	Message string
}

func (e ValidationError) Error() string {
	if e.Value != "" {
		return fmt.Sprintf("agent: %s: %s (got %s)", e.Field, e.Message, e.Value)
	}
	return fmt.Sprintf("agent: %s: %s", e.Field, e.Message)
}

type ValidationErrors []ValidationError

func (e ValidationErrors) Error() string {
	if len(e) == 0 {
		return ""
	}
	if len(e) == 1 {
		return e[0].Error()
	}
	var b strings.Builder
	b.WriteString("agent: multiple validation errors:\n")
	for i, err := range e {
		fmt.Fprintf(&b, "  %d. %s\n", i+1, err.Error())
	}
	return b.String()
}

var (
	LogErrors = func(err error) {
		log.Printf("[profer] error: %v", err)
	}

	DiscardErrors = func(err error) {}

	PanicOnError = func(err error) {
		panic(fmt.Sprintf("profer: %v", err))
	}
)
