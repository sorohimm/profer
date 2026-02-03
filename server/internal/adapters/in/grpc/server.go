package grpc

import (
	"context"
	"fmt"
	"net"
	"time"

	"go.uber.org/zap"
	"google.golang.org/grpc"
	"google.golang.org/grpc/keepalive"
	"google.golang.org/grpc/reflection"

	pb "github.com/sorohimm/profer/api/ingestpb"
	"github.com/sorohimm/profer/server/internal/ports/in"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type ServerConfig struct {
	Port             int
	MaxRecvMsgSize   int
	MaxSendMsgSize   int
	KeepaliveTime    time.Duration
	KeepaliveTimeout time.Duration
	EnableReflection bool
}

func DefaultServerConfig() ServerConfig {
	return ServerConfig{
		Port:             9090,
		MaxRecvMsgSize:   64 * 1024 * 1024,
		MaxSendMsgSize:   64 * 1024 * 1024,
		KeepaliveTime:    30 * time.Second,
		KeepaliveTimeout: 10 * time.Second,
		EnableReflection: true,
	}
}

type Server struct {
	server *grpc.Server
	logger *logger.Logger
	config ServerConfig
}

func NewServer(
	ingestUsecase in.IngestService,
	apiKeyRepo out.AgentTokenRepository,
	targetRepo out.TargetRepository,
	statusStore out.StatusStore,
	configHub out.ConfigHub,
	cfg ServerConfig,
	log *logger.Logger,
) *Server {
	opts := []grpc.ServerOption{
		grpc.MaxRecvMsgSize(cfg.MaxRecvMsgSize),
		grpc.MaxSendMsgSize(cfg.MaxSendMsgSize),
		grpc.KeepaliveParams(keepalive.ServerParameters{
			Time:    cfg.KeepaliveTime,
			Timeout: cfg.KeepaliveTimeout,
		}),
		grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{
			MinTime:             5 * time.Second,
			PermitWithoutStream: true,
		}),
	}

	server := grpc.NewServer(opts...)

	ingestServer := NewIngestServer(
		ingestUsecase,
		apiKeyRepo,
		targetRepo,
		statusStore,
		configHub,
		log,
	)
	pb.RegisterIngestServiceServer(server, ingestServer)

	if cfg.EnableReflection {
		reflection.Register(server)
	}

	return &Server{
		server: server,
		config: cfg,
		logger: log,
	}
}

func (s *Server) Start() error {
	addr := fmt.Sprintf(":%d", s.config.Port)
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return fmt.Errorf("failed to listen on %s: %w", addr, err)
	}

	s.logger.Info("gRPC server listening", zap.String("addr", addr))

	if err := s.server.Serve(listener); err != nil {
		return fmt.Errorf("gRPC server error: %w", err)
	}

	return nil
}

func (s *Server) Stop(ctx context.Context) {
	done := make(chan struct{})
	go func() {
		s.server.GracefulStop()
		close(done)
	}()

	select {
	case <-ctx.Done():
		s.logger.Warn("gRPC server graceful shutdown timed out, forcing stop")
		s.server.Stop()
	case <-done:
		s.logger.Info("gRPC server stopped gracefully")
	}
}
