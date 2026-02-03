package agent

import (
	"context"
	"time"

	"github.com/sorohimm/profer/api/ingestpb"
)

type ProfileCollector interface {
	Collect(ctx context.Context, pt ProfileType) (*CollectedProfile, error)
	CollectWithDuration(ctx context.Context, pt ProfileType, d time.Duration) (*CollectedProfile, error)
	CollectMetadata() *ProfileMetadata
	UpdateProfileSettings(pt ProfileType, settings ProfileSettings)
}

type ProfileSender interface {
	Send(ctx context.Context, profile *CollectedProfile) error
	SendHeartbeat(ctx context.Context, metadata *ProfileMetadata) (time.Duration, error)
	GetProvisioning(ctx context.Context) (*ingestpb.ProvisioningResponse, error)
	WatchProvisioning(ctx context.Context) (ingestpb.IngestService_WatchProvisioningClient, error)
	RegisterAgent(ctx context.Context, cfg *Config) (*RegistrationResult, error)
	Handshake(ctx context.Context) error
	WaitForReady(ctx context.Context) error
	Close() error
}
