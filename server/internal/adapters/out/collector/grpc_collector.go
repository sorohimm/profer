package collector

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/google/pprof/profile"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/keepalive"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/sorohimm/profer/api/agentpb"
	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
)

const MetadataKeyProferToken = "x-profer-token"

type GRPCCollector struct {
	connCache  sync.Map
	clientPool sync.Map
	config     out.CollectorConfig
}

func NewGRPCCollector(config out.CollectorConfig) *GRPCCollector {
	if config.Timeout == 0 {
		config.Timeout = 2 * time.Minute
	}
	return &GRPCCollector{
		config: config,
	}
}

var _ out.Collector = (*GRPCCollector)(nil)

func (c *GRPCCollector) getClient(
	target *entity.Target,
) (agentpb.AgentInternalServiceClient, *grpc.ClientConn, error) {
	addr := c.extractGRPCAddress(target)

	if cached, ok := c.clientPool.Load(addr); ok {
		if client, ok := cached.(agentpb.AgentInternalServiceClient); ok {
			if conn, ok := c.connCache.Load(addr); ok {
				return client, conn.(*grpc.ClientConn), nil
			}
		}
	}

	timeout := time.Duration(target.Config.ScrapeTimeoutNs)
	if timeout == 0 {
		timeout = c.config.Timeout
	}

	opts := []grpc.DialOption{
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithKeepaliveParams(keepalive.ClientParameters{
			Time:                30 * time.Second,
			Timeout:             10 * time.Second,
			PermitWithoutStream: true,
		}),
		grpc.WithDefaultCallOptions(
			grpc.MaxCallRecvMsgSize(100*1024*1024),
			grpc.MaxCallSendMsgSize(1*1024*1024),
		),
	}

	conn, err := grpc.NewClient(addr, opts...)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to connect to %s: %w", addr, err)
	}

	client := agentpb.NewAgentInternalServiceClient(conn)

	c.connCache.Store(addr, conn)
	c.clientPool.Store(addr, client)

	return client, conn, nil
}

func (_ *GRPCCollector) extractGRPCAddress(target *entity.Target) string {
	parsedURL, err := url.Parse(target.Config.URL)
	if err != nil {
		return target.Config.URL
	}

	host := parsedURL.Hostname()
	port := parsedURL.Port()

	if grpcPort, ok := target.Config.Headers["X-Profer-Grpc-Port"]; ok {
		port = grpcPort
	}

	if port == "" {
		port = "6060"
	}

	return host + ":" + port
}

func (*GRPCCollector) getToken(target *entity.Target) string {
	for key, value := range target.Config.Headers {
		if strings.EqualFold(key, MetadataKeyProferToken) {
			return value
		}
	}
	return ""
}

func (c *GRPCCollector) Collect(
	ctx context.Context,
	target *entity.Target,
	profileType valueobject.ProfileType,
	duration time.Duration,
) ([]byte, error) {
	client, _, err := c.getClient(target)
	if err != nil {
		return nil, err
	}

	token := c.getToken(target)
	if token != "" {
		ctx = metadata.AppendToOutgoingContext(ctx, MetadataKeyProferToken, token)
	}

	// Get profile settings from target config
	var debug, rate int32
	var forceGC bool
	if ps, ok := target.Config.Profiles[string(profileType)]; ok {
		debug = int32(ps.Debug)
		rate = int32(ps.Rate)
		forceGC = ps.ForceGCBeforeHeap
	}

	req := &agentpb.ProfileRequest{
		Type:              valueObjectToProtoType(profileType),
		DurationSeconds:   int32(duration.Seconds()),
		Debug:             debug,
		Rate:              rate,
		ForceGcBeforeHeap: forceGC,
	}

	stream, err := client.GetProfile(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("failed to start profile collection: %w", err)
	}

	var buf bytes.Buffer
	for {
		resp, err := stream.Recv()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("failed to receive profile chunk: %w", err)
		}

		buf.Write(resp.DataChunk)

		if resp.IsLast {
			break
		}
	}

	data := buf.Bytes()

	if _, err := profile.ParseData(data); err != nil {
		return nil, fmt.Errorf("invalid profile data: %w", err)
	}

	return data, nil
}

func (c *GRPCCollector) TestConnection(
	ctx context.Context,
	target *entity.Target,
) (*out.ConnectionResult, error) {
	result := &out.ConnectionResult{
		AvailableProfiles: make([]valueobject.ProfileType, 0),
	}

	start := time.Now()

	client, conn, err := c.getClient(target)
	if err != nil {
		result.Error = err.Error()
		return result, nil
	}

	healthClient := healthpb.NewHealthClient(conn)

	healthResp, err := healthClient.Check(ctx, &healthpb.HealthCheckRequest{
		Service: "profer.agent.v1.AgentInternalService",
	})

	result.ResponseTime = time.Since(start)

	if err != nil {
		st, ok := status.FromError(err)
		if ok {
			result.StatusCode = int(st.Code())
			result.Error = st.Message()
		} else {
			result.Error = err.Error()
		}
		return result, nil
	}

	result.Reachable = healthResp.Status == healthpb.HealthCheckResponse_SERVING
	if result.Reachable {
		result.StatusCode = int(codes.OK)

		result.AvailableProfiles = []valueobject.ProfileType{
			valueobject.ProfileTypeCPU,
			valueobject.ProfileTypeHeap,
			valueobject.ProfileTypeGoroutine,
			valueobject.ProfileTypeAllocs,
			valueobject.ProfileTypeBlock,
			valueobject.ProfileTypeMutex,
		}

		token := c.getToken(target)
		if token != "" {
			verifyCtx := metadata.AppendToOutgoingContext(ctx, MetadataKeyProferToken, token)
			verifyReq := &agentpb.ProfileRequest{
				Type:  agentpb.ProfileType_PROFILE_TYPE_HEAP,
				Debug: 0,
			}

			stream, err := client.GetProfile(verifyCtx, verifyReq)
			if err == nil {
				_, _ = stream.Recv()
			}
		}
	}

	return result, nil
}

func (c *GRPCCollector) CollectWithMetadata(
	ctx context.Context,
	target *entity.Target,
	profileType valueobject.ProfileType,
	duration time.Duration,
) (*out.CollectionResult, error) {
	start := time.Now()

	data, err := c.Collect(ctx, target, profileType, duration)
	if err != nil {
		return nil, err
	}

	result := &out.CollectionResult{
		Data:         data,
		CollectedAt:  start,
		ResponseTime: time.Since(start),
		Metadata:     entity.ProfileMetadata{},
	}

	if metadata, err := c.extractMetadataFromProfile(data); err == nil {
		result.Metadata = metadata
	}

	if sampleValues, primaryValue, primaryUnit, err := c.extractSampleValuesFromProfile(data); err == nil {
		result.SampleValues = sampleValues
		result.TotalValue = primaryValue
		result.Unit = primaryUnit
	}

	result.Metadata.NumGoroutine = c.collectGoroutineCount(ctx, target, profileType, data)

	return result, nil
}

func (c *GRPCCollector) collectGoroutineCount(
	ctx context.Context,
	target *entity.Target,
	profileType valueobject.ProfileType,
	profileData []byte,
) int {
	if profileType == valueobject.ProfileTypeGoroutine {
		count, _ := c.countGoroutinesFromProfile(profileData)
		return count
	}

	goroutineCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()

	goroutineData, err := c.Collect(goroutineCtx, target, valueobject.ProfileTypeGoroutine, 0)
	if err != nil {
		return 0
	}

	count, _ := c.countGoroutinesFromProfile(goroutineData)
	return count
}

func (*GRPCCollector) extractMetadataFromProfile(data []byte) (entity.ProfileMetadata, error) {
	prof, err := profile.ParseData(data)
	if err != nil {
		return entity.ProfileMetadata{}, err
	}

	metadata := entity.ProfileMetadata{}

	for _, comment := range prof.Comments {
		switch {
		case strings.HasPrefix(comment, "runtime.version="):
			metadata.GoVersion = strings.TrimPrefix(comment, "runtime.version=")
		case strings.HasPrefix(comment, "runtime.GOOS="):
			metadata.RuntimeOS = strings.TrimPrefix(comment, "runtime.GOOS=")
		case strings.HasPrefix(comment, "runtime.GOARCH="):
			metadata.RuntimeArch = strings.TrimPrefix(comment, "runtime.GOARCH=")
		}
	}

	return metadata, nil
}

func (*GRPCCollector) extractSampleValuesFromProfile(
	data []byte,
) (map[string]entity.SampleValue, int64, string, error) {
	prof, err := profile.ParseData(data)
	if err != nil {
		return nil, 0, "", err
	}

	if len(prof.SampleType) == 0 {
		return nil, 0, "", fmt.Errorf("no sample types in profile")
	}

	priorities := map[string]int{
		"inuse_space":   100,
		"alloc_space":   90,
		"space":         85,
		"inuse_objects": 50,
		"alloc_objects": 40,
		"contentions":   80,
		"delay":         75,
		"samples":       60,
		"cpu":           55,
		"count":         30,
	}

	sampleValues := make(map[string]entity.SampleValue)
	bestIdx := 0
	bestPriority := -1

	for i, st := range prof.SampleType {
		var total int64
		for _, sample := range prof.Sample {
			if i < len(sample.Value) {
				total += sample.Value[i]
			}
		}

		sampleValues[st.Type] = entity.SampleValue{
			Value: total,
			Unit:  st.Unit,
		}

		priority, found := priorities[st.Type]
		if found && priority > bestPriority {
			bestPriority = priority
			bestIdx = i
		}
	}

	primaryType := prof.SampleType[bestIdx].Type
	primaryValue := sampleValues[primaryType].Value
	primaryUnit := sampleValues[primaryType].Unit

	return sampleValues, primaryValue, primaryUnit, nil
}

func (*GRPCCollector) countGoroutinesFromProfile(data []byte) (int, error) {
	prof, err := profile.ParseData(data)
	if err != nil {
		return 0, err
	}

	count := 0
	for _, sample := range prof.Sample {
		if len(sample.Value) > 0 {
			count += int(sample.Value[0])
		}
	}

	return count, nil
}

func (c *GRPCCollector) Close() error {
	c.connCache.Range(func(key, value any) bool {
		if conn, ok := value.(*grpc.ClientConn); ok {
			_ = conn.Close()
		}
		c.connCache.Delete(key)
		c.clientPool.Delete(key)
		return true
	})
	return nil
}

func valueObjectToProtoType(pt valueobject.ProfileType) agentpb.ProfileType {
	switch pt {
	case valueobject.ProfileTypeCPU:
		return agentpb.ProfileType_PROFILE_TYPE_CPU
	case valueobject.ProfileTypeHeap:
		return agentpb.ProfileType_PROFILE_TYPE_HEAP
	case valueobject.ProfileTypeGoroutine:
		return agentpb.ProfileType_PROFILE_TYPE_GOROUTINE
	case valueobject.ProfileTypeAllocs:
		return agentpb.ProfileType_PROFILE_TYPE_ALLOCS
	case valueobject.ProfileTypeBlock:
		return agentpb.ProfileType_PROFILE_TYPE_BLOCK
	case valueobject.ProfileTypeMutex:
		return agentpb.ProfileType_PROFILE_TYPE_MUTEX
	default:
		return agentpb.ProfileType_PROFILE_TYPE_HEAP
	}
}
