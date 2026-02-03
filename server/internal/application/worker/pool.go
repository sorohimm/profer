package worker

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/application/service"
	"github.com/sorohimm/profer/server/internal/domain/entity"
	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type Pool struct {
	profileRepo   out.ProfileRepository
	storage       out.Storage
	collector     out.Collector
	targetRepo    out.TargetRepository
	logger        *logger.Logger
	cancel        context.CancelFunc
	config        Config
	wg            sync.WaitGroup
	jobsProcessed atomic.Int64
	jobsFailed    atomic.Int64
	jobsSkipped   atomic.Int64
	stopped       atomic.Bool
}

type Stats struct {
	InstanceID    string
	JobsProcessed int64
	JobsFailed    int64
	JobsSkipped   int64
}

func NewPool(
	targetRepo out.TargetRepository,
	profileRepo out.ProfileRepository,
	storage out.Storage,
	collector out.Collector,
	config Config,
	log *logger.Logger,
) *Pool {
	if config.Concurrency <= 0 {
		config.Concurrency = 10
	}
	if config.LockDuration <= 0 {
		config.LockDuration = 2 * time.Minute
	}
	if config.PollInterval <= 0 {
		config.PollInterval = 5 * time.Second
	}
	if config.InstanceID == "" {
		config.InstanceID = fmt.Sprintf("worker-%s", uuid.New().String()[:8])
	}
	if log == nil {
		log = logger.NewNop()
	}

	return &Pool{
		targetRepo:  targetRepo,
		profileRepo: profileRepo,
		storage:     storage,
		collector:   collector,
		logger:      log,
		config:      config,
	}
}

func (p *Pool) Start(ctx context.Context) {
	p.logger.Info("starting worker pool",
		zap.Int("concurrency", p.config.Concurrency),
		zap.Duration("lock_duration", p.config.LockDuration),
		zap.Duration("poll_interval", p.config.PollInterval),
		zap.String("instance_id", p.config.InstanceID),
	)

	ctx, p.cancel = context.WithCancel(ctx)

	for i := 0; i < p.config.Concurrency; i++ {
		p.wg.Add(1)
		go p.runWorker(ctx, i)
	}
}

func (p *Pool) Stop() {
	if p.stopped.Swap(true) {
		return
	}

	p.logger.Info("stopping worker pool",
		zap.String("instance_id", p.config.InstanceID),
		zap.Int64("jobs_processed", p.jobsProcessed.Load()),
		zap.Int64("jobs_failed", p.jobsFailed.Load()),
	)

	p.cancel()

	p.wg.Wait()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := p.targetRepo.ReleaseAllLocks(ctx, p.config.InstanceID); err != nil {
		p.logger.Error("failed to release locks on shutdown",
			zap.String("instance_id", p.config.InstanceID),
			zap.Error(err),
		)
	} else {
		p.logger.Info("released all locks on shutdown",
			zap.String("instance_id", p.config.InstanceID),
		)
	}

	p.logger.Info("worker pool stopped")
}

func (p *Pool) Stats() Stats {
	return Stats{
		JobsProcessed: p.jobsProcessed.Load(),
		JobsFailed:    p.jobsFailed.Load(),
		JobsSkipped:   p.jobsSkipped.Load(),
		InstanceID:    p.config.InstanceID,
	}
}

func (p *Pool) runWorker(ctx context.Context, id int) {
	defer p.wg.Done()

	workerID := fmt.Sprintf("%s-w%d", p.config.InstanceID, id)
	log := p.logger.With(zap.String("worker_id", workerID))

	log.Info("worker started")

	p.processNextTarget(ctx, workerID, log)

	ticker := time.NewTicker(p.config.PollInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			log.Info("worker stopping")
			return
		case <-ticker.C:
			p.processNextTarget(ctx, workerID, log)
		}
	}
}

func (p *Pool) processNextTarget(ctx context.Context, workerID string, log *logger.Logger) {
	log.Debug("polling for targets")

	target, err := p.targetRepo.AcquireForScrape(ctx, workerID, p.config.LockDuration)
	if err != nil {
		log.Error("failed to acquire target", zap.Error(err))
		return
	}

	if target == nil {
		log.Debug("no targets due for scraping")
		return
	}

	log = log.With(
		zap.String("target_id", target.ID),
		zap.String("target_name", target.Name),
	)

	enabledTypes := target.EnabledProfileTypes()
	log.Info("scraping target", zap.Int("profile_types", len(enabledTypes)))

	var lastError string
	for _, profileType := range enabledTypes {
		if ctx.Err() != nil {
			break
		}

		err := p.collectProfile(ctx, target, profileType, log)
		if err != nil {
			lastError = err.Error()
			p.jobsFailed.Add(1)
			log.Error("failed to collect profile",
				zap.String("profile_type", string(profileType)),
				zap.Error(err),
			)
		} else {
			p.jobsProcessed.Add(1)
			log.Info("profile collected",
				zap.String("profile_type", string(profileType)),
			)
		}
	}

	nextScrape := time.Now().Add(target.Interval())
	if err := p.targetRepo.ReleaseLock(ctx, target.ID, lastError, nextScrape); err != nil {
		log.Error("failed to release target lock", zap.Error(err))
	}
}

func (p *Pool) collectProfile(
	ctx context.Context,
	target *entity.Target,
	profileType valueobject.ProfileType,
	log *logger.Logger,
) error {
	duration := time.Duration(0)
	if profileType.RequiresDuration() {
		duration = target.GetProfileDuration(profileType)
		if duration == 0 {
			duration = time.Duration(profileType.DefaultDurationSeconds()) * time.Second
		}
	}

	timeout := time.Duration(target.Config.ScrapeTimeoutNs)
	if duration > 0 {
		timeout = duration + 30*time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	result, err := p.collector.CollectWithMetadata(ctx, target, profileType, duration)
	if err != nil {
		return fmt.Errorf("failed to fetch profile: %w", err)
	}

	profile := entity.NewProfile(target.ID, profileType, result.Data)
	profile.Duration = duration
	profile.Metadata = result.Metadata
	profile.CollectedAt = result.CollectedAt
	profile.TotalValue = result.TotalValue
	profile.Unit = result.Unit
	profile.SampleValues = result.SampleValues

	storageKey := service.GenerateStorageKey(profile)
	storagePath, err := p.storage.Store(ctx, storageKey, result.Data)
	if err != nil {
		return fmt.Errorf("failed to store profile: %w", err)
	}
	profile.StoragePath = storagePath
	profile.Data = nil

	if err := p.profileRepo.Create(ctx, profile); err != nil {
		if delErr := p.storage.Delete(ctx, storageKey); delErr != nil {
			log.Warn("failed to cleanup storage after db error",
				zap.String("storage_key", storageKey),
				zap.Error(delErr),
			)
		}
		return fmt.Errorf("failed to save profile metadata: %w", err)
	}

	log.Debug("profile stored",
		zap.String("profile_id", profile.ID),
		zap.String("profile_type", string(profileType)),
		zap.Int64("size", profile.Size),
	)

	return nil
}
