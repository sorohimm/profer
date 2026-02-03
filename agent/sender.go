package agent

import (
	"context"
	"errors"
	"fmt"
	"github.com/sorohimm/profer/api/ingestpb"
	"sync"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/connectivity"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/keepalive"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/types/known/timestamppb"
)

var ingestRequestPool = sync.Pool{
	New: func() interface{} {
		return &ingestpb.IngestProfileRequest{
			Metadata: &ingestpb.ProfileMetadata{
				MemStats: &ingestpb.MemoryStats{},
			},
		}
	},
}

func getIngestRequest() *ingestpb.IngestProfileRequest {
	return ingestRequestPool.Get().(*ingestpb.IngestProfileRequest)
}

func putIngestRequest(req *ingestpb.IngestProfileRequest) {
	req.Data = nil
	req.Labels = nil
	req.ServiceName = ""
	req.ProfileType = ""
	req.CollectedAt = nil
	req.DurationNs = 0

	if req.Metadata != nil {
		req.Metadata.GoVersion = ""
		req.Metadata.RuntimeOs = ""
		req.Metadata.RuntimeArch = ""
		req.Metadata.NumGoroutine = 0
		req.Metadata.NumCpu = 0
		if req.Metadata.MemStats != nil {
			req.Metadata.MemStats.Reset()
		}
	}

	ingestRequestPool.Put(req)
}

type sender struct {
	client       ingestpb.IngestServiceClient
	stream       ingestpb.IngestService_StreamProfilesClient
	conn         *grpc.ClientConn
	labels       map[string]string
	projectToken string
	serviceName  string
	maxRetries   int
	retryDelay   time.Duration
	streamMu     sync.Mutex
	useStream    bool
}

func newSender(cfg *Config) *sender {
	if cfg.Push == nil {
		return nil
	}
	return &sender{
		projectToken: cfg.Push.Token,
		serviceName:  cfg.Base.ServiceName,
		labels:       cfg.Base.Labels,
		maxRetries:   cfg.Push.MaxRetries,
		retryDelay:   cfg.Push.RetryDelay,
		useStream:    cfg.Push.UseStream,
	}
}

func (s *sender) connect(_ context.Context, endpoint string) error {
	opts := []grpc.DialOption{
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithKeepaliveParams(keepalive.ClientParameters{
			Time:                30 * time.Second,
			Timeout:             10 * time.Second,
			PermitWithoutStream: true,
		}),
		grpc.WithDefaultCallOptions(
			grpc.MaxCallRecvMsgSize(MaxGRPCMessageSize),
			grpc.MaxCallSendMsgSize(MaxGRPCMessageSize),
			grpc.WaitForReady(true),
		),
	}

	conn, err := grpc.NewClient(endpoint, opts...)
	if err != nil {
		return fmt.Errorf("failed to connect to %s: %w", endpoint, err)
	}

	s.conn = conn
	s.client = ingestpb.NewIngestServiceClient(conn)

	conn.Connect()

	return nil
}

func (s *sender) WaitForReady(ctx context.Context) error {
	for {
		state := s.conn.GetState()
		if state == connectivity.Ready {
			return nil
		}
		if state == connectivity.Shutdown {
			return fmt.Errorf("connection shut down")
		}
		if !s.conn.WaitForStateChange(ctx, state) {
			return ctx.Err()
		}
	}
}

func (s *sender) Close() error {
	s.streamMu.Lock()
	if s.stream != nil {
		if err := s.stream.CloseSend(); err != nil {
			s.streamMu.Unlock()
			return fmt.Errorf("close stream: %w", err)
		}
		s.stream = nil
	}
	s.streamMu.Unlock()

	if s.conn != nil {
		if err := s.conn.Close(); err != nil {
			return fmt.Errorf("close connection: %w", err)
		}
		s.conn = nil
	}

	return nil
}

func (s *sender) Send(ctx context.Context, profile *CollectedProfile) error {
	var lastErr error

	for attempt := 0; attempt <= s.maxRetries; attempt++ {
		if attempt > 0 {
			delay := s.retryDelay * time.Duration(1<<(attempt-1))
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(delay):
			}
		}

		var err error
		if s.useStream {
			err = s.sendStream(ctx, profile)
		} else {
			err = s.sendUnary(ctx, profile)
		}

		if err == nil {
			return nil
		}

		if isNotFoundError(err) {
			return ErrTargetDeleted
		}

		if isUnauthorizedError(err) {
			return ErrUnauthorized
		}

		lastErr = err
	}

	return fmt.Errorf("failed after %d attempts: %w", s.maxRetries+1, lastErr)
}

func isNotFoundError(err error) bool {
	var current error = err
	for current != nil {
		if st, ok := status.FromError(current); ok && st.Code() == codes.NotFound {
			return true
		}
		current = errors.Unwrap(current)
	}
	return false
}

func isUnauthorizedError(err error) bool {
	var current error = err
	for current != nil {
		if st, ok := status.FromError(current); ok {
			if st.Code() == codes.Unauthenticated || st.Code() == codes.PermissionDenied {
				return true
			}
		}
		current = errors.Unwrap(current)
	}
	return false
}

func (s *sender) sendUnary(ctx context.Context, profile *CollectedProfile) error {
	req, release, err := s.buildRequest(profile)
	if err != nil {
		return err
	}
	defer release()

	ctx = s.withAuth(ctx)

	resp, err := s.client.IngestProfile(ctx, req)
	if err != nil {
		return fmt.Errorf("ingest profile: %w", err)
	}

	if !resp.Success {
		return fmt.Errorf("server error: %s", resp.Error)
	}

	return nil
}

func (s *sender) sendStream(ctx context.Context, profile *CollectedProfile) error {
	req, release, err := s.buildRequest(profile)
	if err != nil {
		return err
	}
	defer release()

	s.streamMu.Lock()
	defer s.streamMu.Unlock()

	if s.stream == nil {
		ctx = s.withAuth(ctx)
		stream, err := s.client.StreamProfiles(ctx)
		if err != nil {
			return fmt.Errorf("create stream: %w", err)
		}
		s.stream = stream
	}

	if err := s.stream.Send(req); err != nil {
		s.stream = nil
		return fmt.Errorf("send to stream: %w", err)
	}

	resp, err := s.stream.Recv()
	if err != nil {
		s.stream = nil
		return fmt.Errorf("receive from stream: %w", err)
	}

	if !resp.Success {
		return fmt.Errorf("server error: %s", resp.Error)
	}

	return nil
}

func (s *sender) withAuth(ctx context.Context) context.Context {
	if s.projectToken != "" {
		md := metadata.New(map[string]string{
			"authorization": "Bearer " + s.projectToken,
		})
		ctx = metadata.NewOutgoingContext(ctx, md)
	}
	return ctx
}

func (s *sender) buildRequest(profile *CollectedProfile) (*ingestpb.IngestProfileRequest, func(), error) {
	compressedData, err := s.compressData(profile.Data)
	if err != nil {
		return nil, nil, fmt.Errorf("compress: %w", err)
	}

	req := getIngestRequest()

	req.ServiceName = s.serviceName
	req.ProfileType = string(profile.Type)
	req.Data = compressedData
	req.CollectedAt = timestamppb.New(profile.CollectedAt)
	req.DurationNs = profile.Duration.Nanoseconds()
	req.Labels = s.labels

	fillProtoMetadata(req.Metadata, &profile.Metadata)

	release := func() { putIngestRequest(req) }
	return req, release, nil
}

func (s *sender) compressData(data []byte) ([]byte, error) {
	buf := getCompressBuffer()
	defer putCompressBuffer(buf)

	gw := getGzipWriter(buf)

	if _, err := gw.Write(data); err != nil {
		putGzipWriter(gw)
		return nil, err
	}

	if err := gw.Close(); err != nil {
		putGzipWriter(gw)
		return nil, err
	}

	putGzipWriter(gw)

	result := make([]byte, buf.Len())
	copy(result, buf.Bytes())
	return result, nil
}

func (s *sender) GetProvisioning(ctx context.Context) (*ingestpb.ProvisioningResponse, error) {
	ctx = s.withAuth(ctx)

	req := &ingestpb.ProvisioningRequest{
		ServiceName: s.serviceName,
		Labels:      s.labels,
	}

	return s.client.GetProvisioning(ctx, req)
}

func (s *sender) Handshake(ctx context.Context) error {
	ctx = s.withAuth(ctx)

	req := &ingestpb.ProvisioningRequest{
		ServiceName: s.serviceName,
		Labels:      s.labels,
	}

	_, err := s.client.GetProvisioning(ctx, req)
	if err != nil {
		if isUnauthorizedError(err) {
			return ErrUnauthorized
		}
		return fmt.Errorf("handshake failed: %w", err)
	}

	return nil
}

func (s *sender) WatchProvisioning(
	ctx context.Context,
) (ingestpb.IngestService_WatchProvisioningClient, error) {
	ctx = s.withAuth(ctx)

	req := &ingestpb.ProvisioningRequest{
		ServiceName: s.serviceName,
		Labels:      s.labels,
	}

	return s.client.WatchProvisioning(ctx, req)
}

func (s *sender) SendHeartbeat(
	ctx context.Context,
	md *ProfileMetadata,
) (time.Duration, error) {
	ctx = s.withAuth(ctx)

	req := &ingestpb.HeartbeatRequest{
		ServiceName: s.serviceName,
		Labels:      s.labels,
	}

	if md != nil {
		req.Metadata = toProtoMetadata(md)
	}

	resp, err := s.client.Heartbeat(ctx, req)
	if err != nil {
		return 0, fmt.Errorf("heartbeat: %w", err)
	}

	if !resp.Success {
		return 0, fmt.Errorf("heartbeat rejected")
	}

	return time.Duration(resp.NextIntervalMs) * time.Millisecond, nil
}

type RegistrationResult struct {
	ServerConfig  *ingestpb.ProvisioningResponse
	TargetID      string
	ConfigSource  string
	ConfigChanged bool
}

func (s *sender) RegisterAgent(ctx context.Context, cfg *Config) (*RegistrationResult, error) {
	ctx = s.withAuth(ctx)

	profiles := make(map[string]*ingestpb.AgentProfileSettings)
	for pt, settings := range cfg.Base.Profiles {
		profiles[string(pt)] = &ingestpb.AgentProfileSettings{
			IntervalNs:        int64(settings.Interval),
			DurationNs:        int64(settings.Duration),
			Debug:             int32(settings.Debug),
			ForceGcBeforeHeap: settings.ForceGCBeforeHeap,
			Rate:              int32(settings.Rate),
		}
	}

	req := &ingestpb.RegisterAgentRequest{
		ServiceName: s.serviceName,
		Labels:      s.labels,
		Profiles:    profiles,
		ConfigHash:  cfg.Hash(),
	}

	resp, err := s.client.RegisterAgent(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("register agent: %w", err)
	}

	if !resp.Success {
		return nil, fmt.Errorf("registration failed: %s", resp.Error)
	}

	return &RegistrationResult{
		TargetID:      resp.TargetId,
		ConfigSource:  resp.ConfigSource,
		ConfigChanged: resp.ConfigChanged,
		ServerConfig:  resp.ServerConfig,
	}, nil
}
