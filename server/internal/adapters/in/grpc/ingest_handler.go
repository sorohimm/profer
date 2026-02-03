package grpc

import (
	"compress/gzip"
	"context"
	"errors"
	"io"
	"strings"
	"time"

	"go.uber.org/zap"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"

	"github.com/sorohimm/profer/api/ingestpb"
	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
	"github.com/sorohimm/profer/server/pkg/security"
)

type IngestServer struct {
	ingestpb.UnimplementedIngestServiceServer
	ingestUsecase in.IngestService
	apiKeyRepo    out.AgentTokenRepository
	targetRepo    out.TargetRepository
	statusStore   out.StatusStore
	configHub     out.ConfigHub
	logger        *logger.Logger
}

func NewIngestServer(
	ingestUsecase in.IngestService,
	apiKeyRepo out.AgentTokenRepository,
	targetRepo out.TargetRepository,
	statusStore out.StatusStore,
	configHub out.ConfigHub,
	logger *logger.Logger,
) *IngestServer {
	return &IngestServer{
		ingestUsecase: ingestUsecase,
		apiKeyRepo:    apiKeyRepo,
		targetRepo:    targetRepo,
		statusStore:   statusStore,
		configHub:     configHub,
		logger:        logger,
	}
}

func (s *IngestServer) IngestProfile(
	ctx context.Context,
	req *ingestpb.IngestProfileRequest,
) (*ingestpb.IngestProfileResponse, error) {
	projectID, err := s.authenticate(ctx)
	if err != nil {
		return nil, err
	}

	profile, err := s.processProfile(ctx, projectID, req)
	if err != nil {
		s.logger.Error("failed to ingest profile",
			zap.String("service", req.ServiceName),
			zap.String("type", req.ProfileType),
			zap.Error(err),
		)
		if st, ok := status.FromError(err); ok && st.Code() == codes.NotFound {
			return nil, err
		}
		return &ingestpb.IngestProfileResponse{
			Success: false,
			Error:   err.Error(),
		}, nil
	}

	return &ingestpb.IngestProfileResponse{
		Id:      profile.ID,
		Size:    profile.Size,
		Success: true,
	}, nil
}

func (s *IngestServer) StreamProfiles(stream ingestpb.IngestService_StreamProfilesServer) error {
	ctx := stream.Context()

	projectID, err := s.authenticate(ctx)
	if err != nil {
		return err
	}

	for {
		req, err := stream.Recv()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return status.Errorf(codes.Internal, "receive error: %v", err)
		}

		profile, err := s.processProfile(ctx, projectID, req)
		if err != nil {
			s.logger.Error("failed to ingest profile in stream",
				zap.String("service", req.ServiceName),
				zap.String("type", req.ProfileType),
				zap.Error(err),
			)
			if st, ok := status.FromError(err); ok && st.Code() == codes.NotFound {
				return err
			}
			if sendErr := stream.Send(&ingestpb.IngestProfileResponse{
				Success: false,
				Error:   err.Error(),
			}); sendErr != nil {
				return status.Errorf(codes.Internal, "send error: %v", sendErr)
			}
			continue
		}

		if err := stream.Send(&ingestpb.IngestProfileResponse{
			Id:      profile.ID,
			Size:    profile.Size,
			Success: true,
		}); err != nil {
			return status.Errorf(codes.Internal, "send error: %v", err)
		}
	}
}

func (s *IngestServer) authenticate(ctx context.Context) (string, error) {
	md, ok := metadata.FromIncomingContext(ctx)
	if !ok {
		return "", status.Error(codes.Unauthenticated, "missing metadata")
	}

	var token string
	if authValues := md.Get("authorization"); len(authValues) > 0 {
		auth := authValues[0]
		if strings.HasPrefix(auth, "Bearer ") {
			token = strings.TrimPrefix(auth, "Bearer ")
		} else {
			token = auth
		}
	}

	if token == "" {
		if apiKeyValues := md.Get("x-api-key"); len(apiKeyValues) > 0 {
			token = apiKeyValues[0]
		}
	}

	if token == "" {
		if proferKeyValues := md.Get("x-profer-key"); len(proferKeyValues) > 0 {
			token = proferKeyValues[0]
		}
	}

	if token == "" {
		return "", status.Error(codes.Unauthenticated, "missing API key")
	}

	if !security.IsValidFormat(token) {
		return "", status.Error(codes.Unauthenticated, "invalid API key format")
	}

	prefix := security.ExtractPrefix(token)
	if prefix == "" {
		return "", status.Error(codes.Unauthenticated, "invalid API key format")
	}

	keys, err := s.apiKeyRepo.GetByPrefix(ctx, prefix)
	if err != nil {
		s.logger.Error("failed to lookup API key", zap.Error(err))
		return "", status.Error(codes.Internal, "authentication failed")
	}

	for _, key := range keys {
		if !security.VerifyToken(token, key.KeyHash) {
			continue
		}

		if key.IsExpired() {
			return "", status.Error(codes.Unauthenticated, "API key expired")
		}
		if key.IsRevoked() {
			return "", status.Error(codes.Unauthenticated, "API key revoked")
		}

		go func() {
			if err := s.apiKeyRepo.UpdateLastUsed(context.Background(), key.ID); err != nil {
				s.logger.Error("failed to update last used", zap.Error(err))
			}
		}()

		return key.ProjectID, nil
	}

	return "", status.Error(codes.Unauthenticated, "invalid API key")
}

func (s *IngestServer) processProfile(
	ctx context.Context,
	projectID string,
	req *ingestpb.IngestProfileRequest,
) (*in.IngestResult, error) {
	profileType := valueobject.ProfileType(req.ProfileType)
	if !profileType.Valid() {
		return nil, status.Errorf(
			codes.InvalidArgument,
			"invalid profile type: %s",
			req.ProfileType,
		)
	}

	profileData := req.Data
	if len(profileData) >= 2 && profileData[0] == 0x1f && profileData[1] == 0x8b {
		gr, err := gzip.NewReader(io.NopCloser(strings.NewReader(string(profileData))))
		if err == nil {
			decompressed, err := io.ReadAll(gr)
			gr.Close()
			if err == nil {
				profileData = decompressed
			}
		}
	}

	if len(profileData) == 0 {
		return nil, status.Error(codes.InvalidArgument, "empty profile data")
	}

	var collectedAt = req.CollectedAt.AsTime()
	if collectedAt.IsZero() {
		collectedAt = req.CollectedAt.AsTime()
	}

	ingestReq := in.IngestProfileDTO{
		ServiceName: req.ServiceName,
		ProjectID:   projectID,
		ProfileType: profileType,
		Data:        profileData,
		CollectedAt: collectedAt,
		Duration:    time.Duration(req.DurationNs),
		Labels:      req.Labels,
		Compressed:  false,
	}

	if req.Metadata != nil {
		ingestReq.Metadata = in.IngestMetadata{
			GoVersion:    req.Metadata.GoVersion,
			RuntimeOS:    req.Metadata.RuntimeOs,
			RuntimeArch:  req.Metadata.RuntimeArch,
			NumGoroutine: int(req.Metadata.NumGoroutine),
			NumCPU:       int(req.Metadata.NumCpu),
		}

		if req.Metadata.MemStats != nil {
			ingestReq.Metadata.MemStats = &in.IngestMemStats{
				Alloc:      req.Metadata.MemStats.Alloc,
				TotalAlloc: req.Metadata.MemStats.TotalAlloc,
				Sys:        req.Metadata.MemStats.Sys,
				NumGC:      req.Metadata.MemStats.NumGc,
				HeapAlloc:  req.Metadata.MemStats.HeapAlloc,
				HeapSys:    req.Metadata.MemStats.HeapSys,
				HeapInuse:  req.Metadata.MemStats.HeapInuse,
			}
		}
	}

	profile, err := s.ingestUsecase.Ingest(ctx, ingestReq)
	if err != nil {
		if errors.Is(err, entity.ErrTargetDeleted) {
			return nil, status.Error(codes.NotFound, "target has been deleted")
		}
		return nil, status.Errorf(codes.Internal, "failed to ingest profile: %v", err)
	}

	return &in.IngestResult{
		ID:   profile.ID,
		Size: profile.Size,
	}, nil
}

func (s *IngestServer) GetProvisioning(
	ctx context.Context,
	req *ingestpb.ProvisioningRequest,
) (*ingestpb.ProvisioningResponse, error) {
	projectID, err := s.authenticate(ctx)
	if err != nil {
		return nil, err
	}

	return s.buildProvisioningResponse(ctx, projectID, req.ServiceName)
}

func (s *IngestServer) WatchProvisioning(
	req *ingestpb.ProvisioningRequest,
	stream ingestpb.IngestService_WatchProvisioningServer,
) error {
	ctx := stream.Context()

	projectID, err := s.authenticate(ctx)
	if err != nil {
		return err
	}

	target, err := s.findTargetByName(ctx, projectID, req.ServiceName)
	if err != nil {
		return status.Errorf(codes.Internal, "failed to lookup target: %v", err)
	}

	resp, err := s.buildProvisioningResponse(ctx, projectID, req.ServiceName)
	if err != nil {
		return err
	}
	if err := stream.Send(resp); err != nil {
		return status.Errorf(codes.Internal, "send initial config: %v", err)
	}

	if s.configHub == nil || target == nil {
		<-ctx.Done()
		return nil
	}

	sub := s.configHub.Subscribe(target.ID)
	defer sub.Close()

	s.logger.Debug("provisioning: watch stream started",
		zap.String("project_id", projectID),
		zap.String("service", req.ServiceName),
		zap.String("target_id", target.ID),
	)

	for {
		select {
		case <-ctx.Done():
			s.logger.Debug("provisioning: watch stream ended",
				zap.String("project_id", projectID),
				zap.String("service", req.ServiceName),
				zap.String("target_id", target.ID),
			)
			return nil
		case _, ok := <-sub.Events():
			if !ok {
				return nil
			}
			resp, err := s.buildProvisioningResponse(ctx, projectID, req.ServiceName)
			if err != nil {
				s.logger.Warn("provisioning: failed to build response on update",
					zap.String("project_id", projectID),
					zap.String("target_id", target.ID),
					zap.Error(err),
				)
				continue
			}
			if err := stream.Send(resp); err != nil {
				return status.Errorf(codes.Internal, "send config update: %v", err)
			}
			s.logger.Debug("provisioning: config update pushed",
				zap.String("project_id", projectID),
				zap.String("service", req.ServiceName),
				zap.String("target_id", target.ID),
			)
		}
	}
}

func (s *IngestServer) buildProvisioningResponse(
	ctx context.Context,
	projectID, serviceName string,
) (*ingestpb.ProvisioningResponse, error) {
	resp := &ingestpb.ProvisioningResponse{
		Profiles: make(map[string]*ingestpb.ProvisioningProfileSettings),
		Enabled:  true,
	}

	if s.targetRepo == nil {
		return resp, nil
	}

	targets, _, err := s.targetRepo.List(ctx, out.TargetListFilter{
		ProjectID: projectID,
		Search:    serviceName,
	})
	if err != nil {
		s.logger.Warn("provisioning: failed to list targets",
			zap.String("project_id", projectID),
			zap.String("service", serviceName),
			zap.Error(err),
		)
		return resp, nil
	}

	var matchIdx = -1
	for i, t := range targets {
		if t.Name == serviceName {
			matchIdx = i
			break
		}
	}

	if matchIdx >= 0 {
		matched := targets[matchIdx]
		resp.Enabled = matched.Config.Enabled && matched.Config.Mode == entity.TargetModePush
		resp.IsUiOverride = matched.Config.IsManualOverride

		for pt, ps := range matched.Config.Profiles {
			if !ps.Enabled {
				continue
			}
			settings := &ingestpb.ProvisioningProfileSettings{
				IntervalNs:        ps.IntervalNs,
				DurationNs:        ps.DurationNs,
				Debug:             int32(ps.Debug),
				ForceGcBeforeHeap: ps.ForceGCBeforeHeap,
				Rate:              int32(ps.Rate),
			}

			if settings.IntervalNs == 0 {
				settings.IntervalNs = int64(entity.DefaultProfileInterval)
			}

			resp.Profiles[pt] = settings
		}
	} else {
		pushURL := "push://" + projectID + "/" + serviceName
		if archived, _ := s.targetRepo.GetByURL(ctx, pushURL); archived != nil && archived.ArchivedAt != nil {
			resp.Enabled = false
			return resp, nil
		}
	}

	return resp, nil
}

func (s *IngestServer) Heartbeat(
	ctx context.Context,
	req *ingestpb.HeartbeatRequest,
) (*ingestpb.HeartbeatResponse, error) {
	projectID, err := s.authenticate(ctx)
	if err != nil {
		return nil, err
	}

	s.processHeartbeat(ctx, projectID, req.ServiceName)

	return &ingestpb.HeartbeatResponse{
		Success:        true,
		NextIntervalMs: 0,
	}, nil
}

func (s *IngestServer) processHeartbeat(ctx context.Context, projectID, serviceName string) {
	if s.statusStore == nil || s.targetRepo == nil {
		return
	}

	target, _ := s.findTargetByName(ctx, projectID, serviceName)
	if target == nil {
		return
	}

	if err := s.targetRepo.UpdateLastSeen(ctx, target.ID); err != nil {
		s.logger.Warn("failed to update last_seen_at on heartbeat",
			zap.String("service", serviceName),
			zap.String("target_id", target.ID),
			zap.Error(err),
		)
	}

	statusData := out.TargetStatusData{
		ID:       target.ID,
		LastSeen: time.Now(),
	}

	if err := s.statusStore.SetStatus(ctx, statusData); err != nil {
		s.logger.Warn("failed to publish status on heartbeat",
			zap.String("service", serviceName),
			zap.String("target_id", target.ID),
			zap.Error(err),
		)
		return
	}

	s.logger.Debug("heartbeat received",
		zap.String("service", serviceName),
		zap.String("target_id", target.ID),
	)
}

func (s *IngestServer) RegisterAgent(
	ctx context.Context,
	req *ingestpb.RegisterAgentRequest,
) (*ingestpb.RegisterAgentResponse, error) {
	projectID, err := s.authenticate(ctx)
	if err != nil {
		return nil, err
	}

	if req.ServiceName == "" {
		return &ingestpb.RegisterAgentResponse{
			Success: false,
			Error:   "service_name is required",
		}, nil
	}

	parsed := s.parseAgentConfig(req)

	target, err := s.findTargetByName(ctx, projectID, req.ServiceName)
	if err != nil {
		return &ingestpb.RegisterAgentResponse{
			Success: false,
			Error:   "failed to lookup target",
		}, nil
	}

	var result *registerResult
	if target == nil {
		result, err = s.createTargetForAgent(ctx, projectID, req, parsed)
	} else {
		result, err = s.updateTargetFromAgent(ctx, projectID, target, req, parsed)
	}

	if err != nil {
		return &ingestpb.RegisterAgentResponse{
			Success: false,
			Error:   err.Error(),
		}, nil
	}

	return &ingestpb.RegisterAgentResponse{
		Success:       true,
		TargetId:      result.targetID,
		ConfigSource:  result.configSource,
		ConfigChanged: result.configChanged,
		ServerConfig:  result.serverConfig,
	}, nil
}

type registerResult struct {
	serverConfig  *ingestpb.ProvisioningResponse
	targetID      string
	configSource  string
	configChanged bool
}

type parsedAgentConfig struct {
	profiles       map[string]entity.ProfileSettings
	sdkConfigState *entity.SDKConfigState
}

func (*IngestServer) parseAgentConfig(req *ingestpb.RegisterAgentRequest) *parsedAgentConfig {
	profiles := make(map[string]entity.ProfileSettings)

	for ptStr, agentSettings := range req.Profiles {
		pt := valueobject.ProfileType(ptStr)
		if !pt.Valid() {
			continue
		}

		profiles[ptStr] = entity.ProfileSettings{
			Enabled:           true,
			IntervalNs:        agentSettings.IntervalNs,
			DurationNs:        agentSettings.DurationNs,
			Rate:              int(agentSettings.Rate),
			Debug:             int(agentSettings.Debug),
			ForceGCBeforeHeap: agentSettings.ForceGcBeforeHeap,
		}
	}

	return &parsedAgentConfig{
		profiles: profiles,
		sdkConfigState: &entity.SDKConfigState{
			Profiles:   profiles,
			ReceivedAt: time.Now(),
		},
	}
}

func (s *IngestServer) findTargetByName(
	ctx context.Context,
	projectID, serviceName string,
) (*entity.Target, error) {
	targets, _, err := s.targetRepo.List(ctx, out.TargetListFilter{
		ProjectID: projectID,
		Search:    serviceName,
	})
	if err != nil {
		s.logger.Error("failed to list targets for registration",
			zap.String("service", serviceName),
			zap.Error(err),
		)
		return nil, err
	}

	for _, t := range targets {
		if t.Name == serviceName {
			return t, nil
		}
	}
	return nil, nil
}

func (s *IngestServer) createTargetForAgent(
	ctx context.Context,
	projectID string,
	req *ingestpb.RegisterAgentRequest,
	parsed *parsedAgentConfig,
) (*registerResult, error) {
	targetID, err := s.ingestUsecase.GetOrCreateService(ctx, projectID, req.ServiceName, req.Labels)
	if err != nil {
		s.logger.Error("failed to get/create target for agent",
			zap.String("service", req.ServiceName),
			zap.Error(err),
		)
		return nil, errors.New("failed to create target")
	}

	target, err := s.targetRepo.GetByID(ctx, targetID)
	if err != nil {
		s.logger.Error("failed to fetch created target",
			zap.String("service", req.ServiceName),
			zap.String("target_id", targetID),
			zap.Error(err),
		)
		return nil, errors.New("failed to fetch target")
	}

	if target.Config.IsManualOverride && target.Config.LastCodeConfig != nil {
		return s.updateTargetFromAgent(ctx, projectID, target, req, parsed)
	}

	target.Config.Profiles = parsed.profiles
	target.Config.ConfigHash = req.ConfigHash
	target.Config.IsManualOverride = false
	target.Config.LastCodeConfig = parsed.sdkConfigState

	s.mergeLabels(target, req.Labels)

	target.UpdatedAt = time.Now()
	if err := s.targetRepo.Update(ctx, target); err != nil {
		s.logger.Warn("failed to update target with agent config",
			zap.String("service", req.ServiceName),
			zap.String("target_id", targetID),
			zap.Error(err),
		)
	}

	s.logger.Info("agent registered (target created/updated)",
		zap.String("service", req.ServiceName),
		zap.String("target_id", target.ID),
		zap.Int("profiles", len(parsed.profiles)),
		zap.String("config_hash", req.ConfigHash),
	)

	serverConfig, _ := s.buildProvisioningResponse(ctx, projectID, req.ServiceName)

	return &registerResult{
		targetID:      target.ID,
		configSource:  "code",
		configChanged: true,
		serverConfig:  serverConfig,
	}, nil
}

func (s *IngestServer) updateTargetFromAgent(
	ctx context.Context,
	projectID string,
	target *entity.Target,
	req *ingestpb.RegisterAgentRequest,
	parsed *parsedAgentConfig,
) (*registerResult, error) {
	result := &registerResult{
		targetID: target.ID,
	}

	oldHash := target.Config.ConfigHash
	result.configChanged = oldHash != "" && oldHash != req.ConfigHash

	if result.configChanged {
		s.logger.Info("agent config hash changed, resetting manual override",
			zap.String("service", req.ServiceName),
			zap.String("old_hash", oldHash),
			zap.String("new_hash", req.ConfigHash),
		)
		target.Config.IsManualOverride = false
	}

	target.Config.LastCodeConfig = parsed.sdkConfigState
	target.Config.ConfigHash = req.ConfigHash

	if target.Config.IsManualOverride {
		result.configSource = "ui"
		result.serverConfig, _ = s.buildProvisioningResponse(ctx, projectID, req.ServiceName)
		s.logger.Debug("agent registered (UI override active)",
			zap.String("service", req.ServiceName),
			zap.String("target_id", target.ID),
		)
	} else {
		result.configSource = "code"
		s.applyAgentConfigToTarget(target, req, parsed)
		s.logger.Info("agent registered (config from code)",
			zap.String("service", req.ServiceName),
			zap.String("target_id", target.ID),
			zap.Bool("config_changed", result.configChanged),
		)
	}

	s.mergeLabels(target, req.Labels)

	target.UpdatedAt = time.Now()
	if err := s.targetRepo.Update(ctx, target); err != nil {
		s.logger.Warn("failed to update target from agent config",
			zap.String("service", req.ServiceName),
			zap.Error(err),
		)
	}

	// Always return server config so agent knows which profiles are enabled
	if result.serverConfig == nil {
		result.serverConfig, _ = s.buildProvisioningResponse(ctx, projectID, req.ServiceName)
	}

	return result, nil
}

func (s *IngestServer) applyAgentConfigToTarget(
	target *entity.Target,
	_ *ingestpb.RegisterAgentRequest,
	parsed *parsedAgentConfig,
) {
	target.Config.Profiles = parsed.profiles
}

func (s *IngestServer) mergeLabels(target *entity.Target, newLabels map[string]string) {
	if newLabels == nil {
		return
	}
	if target.Labels == nil {
		target.Labels = make(map[string]string)
	}
	for k, v := range newLabels {
		if _, exists := target.Labels[k]; !exists {
			target.Labels[k] = v
		}
	}
}
