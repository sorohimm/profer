package agent

import (
	"bytes"
	"context"
	"crypto/subtle"
	"fmt"
	"log"
	"net"
	"runtime"
	"runtime/pprof"
	"time"

	"github.com/sorohimm/profer/api/agentpb"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type server struct {
	agentpb.UnimplementedAgentInternalServiceServer
	server       *grpc.Server
	healthServer *health.Server
	collector    ProfileCollector
	token        string
}

func (a *Agent) StartServer() error {
	if a.config.Pull == nil {
		return fmt.Errorf("agent: Pull config is required for pull-mode server")
	}
	if a.config.Pull.Token == "" {
		return fmt.Errorf("agent: Token is required for pull-mode server")
	}

	token := a.config.Pull.Token
	port := a.config.Pull.Port

	streamInterceptor := newStreamAuthInterceptor(token)
	unaryInterceptor := newUnaryAuthInterceptor(token)

	srv := grpc.NewServer(
		grpc.StreamInterceptor(streamInterceptor),
		grpc.UnaryInterceptor(unaryInterceptor),
	)

	healthServer := health.NewServer()
	healthpb.RegisterHealthServer(srv, healthServer)

	ps := &server{
		server:       srv,
		healthServer: healthServer,
		token:        token,
		collector:    a.collector,
	}
	agentpb.RegisterAgentInternalServiceServer(srv, ps)

	healthServer.SetServingStatus("", healthpb.HealthCheckResponse_SERVING)
	healthServer.SetServingStatus(
		"profer.agent.v1.AgentInternalService",
		healthpb.HealthCheckResponse_SERVING,
	)

	listener, err := net.Listen("tcp", fmt.Sprintf(":%d", port))
	if err != nil {
		return fmt.Errorf("failed to listen on port %d: %w", port, err)
	}

	a.mu.Lock()
	a.server = ps
	a.mu.Unlock()

	a.wg.Add(1)
	go func() {
		defer a.wg.Done()

		log.Printf("[Profer] server is listening on :%d", port)

		if err := srv.Serve(listener); err != nil {
			a.handleError(fmt.Errorf("pull server: %w", err))
		}
	}()

	return nil
}

func (a *Agent) StopServer(ctx context.Context) error {
	a.mu.Lock()
	ps := a.server
	a.mu.Unlock()

	if ps == nil || ps.server == nil {
		return nil
	}

	if ps.healthServer != nil {
		ps.healthServer.SetServingStatus("", healthpb.HealthCheckResponse_NOT_SERVING)
		ps.healthServer.SetServingStatus(
			"profer.agent.v1.AgentInternalService",
			healthpb.HealthCheckResponse_NOT_SERVING,
		)
	}

	done := make(chan struct{})
	go func() {
		ps.server.GracefulStop()
		close(done)
	}()

	select {
	case <-ctx.Done():
		ps.server.Stop()
		return ctx.Err()
	case <-done:
		return nil
	}
}

func (ps *server) GetProfile(
	req *agentpb.ProfileRequest,
	stream agentpb.AgentInternalService_GetProfileServer,
) error {
	profileType := protoToProfileType(req.Type)

	// Apply rate settings before collecting profile
	ps.applyRateSettings(profileType, int(req.Rate))

	var buf bytes.Buffer
	var err error

	switch profileType {
	case ProfileTypeCPU:
		duration := time.Duration(req.DurationSeconds) * time.Second
		if duration < MinCPUProfileDuration {
			duration = DefaultCPUProfileDuration
		}
		if duration > MaxCPUProfileDuration {
			duration = MaxCPUProfileDuration
		}

		if err = pprof.StartCPUProfile(&buf); err != nil {
			return status.Errorf(codes.Internal, "failed to start CPU profile: %v", err)
		}
		time.Sleep(duration)
		pprof.StopCPUProfile()

	case ProfileTypeHeap:
		// Force GC before heap profile for more accurate results
		if req.ForceGcBeforeHeap {
			runtime.GC()
		}

		p := pprof.Lookup("heap")
		if p == nil {
			return status.Errorf(codes.InvalidArgument, "heap profile not available")
		}

		debug := int(req.Debug)
		if debug < 0 || debug > 2 {
			debug = 0
		}

		if err = p.WriteTo(&buf, debug); err != nil {
			return status.Errorf(codes.Internal, "failed to write profile: %v", err)
		}

	default:
		pprofName, ok := profileToPprof[profileType]
		if !ok {
			pprofName = "heap"
		}
		p := pprof.Lookup(pprofName)
		if p == nil {
			return status.Errorf(codes.InvalidArgument, "unknown profile type: %s", pprofName)
		}

		debug := int(req.Debug)
		if debug < 0 || debug > 2 {
			debug = 0
		}

		if err = p.WriteTo(&buf, debug); err != nil {
			return status.Errorf(codes.Internal, "failed to write profile: %v", err)
		}
	}

	data := buf.Bytes()
	totalSize := int64(len(data))
	chunkIndex := int32(0)

	for offset := 0; offset < len(data); offset += ChunkSize {
		end := offset + ChunkSize
		if end > len(data) {
			end = len(data)
		}

		chunk := data[offset:end]
		isLast := end >= len(data)

		resp := &agentpb.ProfileResponse{
			DataChunk:  chunk,
			TotalSize:  totalSize,
			ChunkIndex: chunkIndex,
			IsLast:     isLast,
		}

		if err := stream.Send(resp); err != nil {
			return status.Errorf(codes.Internal, "failed to send chunk: %v", err)
		}

		chunkIndex++
	}

	return nil
}

func (*server) applyRateSettings(profileType ProfileType, rate int) {
	if rate <= 0 {
		return
	}

	switch profileType {
	case ProfileTypeCPU:
		runtime.SetCPUProfileRate(rate)
	case ProfileTypeBlock:
		runtime.SetBlockProfileRate(rate)
	case ProfileTypeMutex:
		runtime.SetMutexProfileFraction(rate)
	case ProfileTypeHeap, ProfileTypeAllocs:
		runtime.MemProfileRate = rate
	}
}

func protoToProfileType(pt agentpb.ProfileType) ProfileType {
	switch pt {
	case agentpb.ProfileType_PROFILE_TYPE_CPU:
		return ProfileTypeCPU
	case agentpb.ProfileType_PROFILE_TYPE_HEAP:
		return ProfileTypeHeap
	case agentpb.ProfileType_PROFILE_TYPE_GOROUTINE:
		return ProfileTypeGoroutine
	case agentpb.ProfileType_PROFILE_TYPE_ALLOCS:
		return ProfileTypeAllocs
	case agentpb.ProfileType_PROFILE_TYPE_BLOCK:
		return ProfileTypeBlock
	case agentpb.ProfileType_PROFILE_TYPE_MUTEX:
		return ProfileTypeMutex
	case agentpb.ProfileType_PROFILE_TYPE_THREADCREATE:
		return ProfileTypeThreadCreate
	default:
		return ProfileTypeHeap
	}
}

func newStreamAuthInterceptor(expectedToken string) grpc.StreamServerInterceptor {
	return func(srv interface{}, ss grpc.ServerStream, info *grpc.StreamServerInfo, handler grpc.StreamHandler) error {
		if info.FullMethod == "/grpc.health.v1.Health/Check" ||
			info.FullMethod == "/grpc.health.v1.Health/Watch" {
			return handler(srv, ss)
		}

		if err := validateToken(ss.Context(), expectedToken); err != nil {
			return err
		}
		return handler(srv, ss)
	}
}

func newUnaryAuthInterceptor(expectedToken string) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req interface{}, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (interface{}, error) {
		if info.FullMethod == "/grpc.health.v1.Health/Check" {
			return handler(ctx, req)
		}

		if err := validateToken(ctx, expectedToken); err != nil {
			return nil, err
		}
		return handler(ctx, req)
	}
}

func validateToken(ctx context.Context, expectedToken string) error {
	md, ok := metadata.FromIncomingContext(ctx)
	if !ok {
		return status.Error(codes.Unauthenticated, "missing metadata")
	}

	tokens := md.Get(MetadataKeyProferToken)
	if len(tokens) == 0 {
		return status.Error(codes.Unauthenticated, "missing x-profer-token")
	}

	token := tokens[0]
	if subtle.ConstantTimeCompare([]byte(token), []byte(expectedToken)) != 1 {
		return status.Error(codes.Unauthenticated, "invalid token")
	}

	return nil
}
