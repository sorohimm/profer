package statusstore

import (
	"context"
	"sync"
	"time"

	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/domain/valueobject"
	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

type LocalStore struct {
	logger          *logger.Logger
	done            chan struct{}
	statuses        sync.Map
	subscribers     sync.Map
	wg              sync.WaitGroup
	closeOnce       sync.Once
	cleanupInterval time.Duration
	offlineTimeout  time.Duration
}

type localSubscription struct {
	events    chan out.StatusEvent
	done      chan struct{}
	store     *LocalStore
	closeOnce sync.Once
}

func (s *localSubscription) Events() <-chan out.StatusEvent {
	return s.events
}

func (s *localSubscription) Close() {
	s.closeOnce.Do(func() {
		close(s.done)
		s.store.subscribers.Delete(s)
		close(s.events)
	})
}

type LocalStoreConfig struct {
	CleanupInterval time.Duration
}

func DefaultLocalStoreConfig() LocalStoreConfig {
	return LocalStoreConfig{
		CleanupInterval: 60 * time.Second,
	}
}

func NewLocalStore(cfg LocalStoreConfig, log *logger.Logger) *LocalStore {
	if log == nil {
		log = logger.NewNop()
	}

	store := &LocalStore{
		offlineTimeout:  valueobject.StaleThreshold * 2,
		cleanupInterval: cfg.CleanupInterval,
		logger:          log,
		done:            make(chan struct{}),
	}

	store.wg.Add(1)
	go store.cleanupLoop()

	log.Info("local status store initialized")

	return store
}

func (s *LocalStore) SetStatus(_ context.Context, data out.TargetStatusData) error {
	data.Status = s.calculateStatus(data.LastSeen)

	s.statuses.Store(data.ID, &data)

	event := out.StatusEvent{
		Type: "status_change",
		Data: data,
	}
	s.publish(event)

	return nil
}

func (s *LocalStore) GetStatus(_ context.Context, targetID string) (*out.TargetStatusData, error) {
	val, ok := s.statuses.Load(targetID)
	if !ok {
		return nil, nil
	}

	data := val.(*out.TargetStatusData)
	data.Status = s.calculateStatus(data.LastSeen)

	return data, nil
}

func (s *LocalStore) DeleteStatus(_ context.Context, targetID string) error {
	s.statuses.Delete(targetID)
	return nil
}

func (s *LocalStore) Subscribe(_ context.Context) (out.Subscription, error) {
	sub := &localSubscription{
		events: make(chan out.StatusEvent, 100),
		done:   make(chan struct{}),
		store:  s,
	}

	s.subscribers.Store(sub, true)

	return sub, nil
}

func (s *LocalStore) Close() error {
	s.closeOnce.Do(func() {
		close(s.done)
		s.wg.Wait()

		s.subscribers.Range(func(key, _ any) bool {
			sub := key.(*localSubscription)
			sub.Close()
			return true
		})

		s.logger.Info("local status store closed")
	})
	return nil
}

func (s *LocalStore) publish(event out.StatusEvent) {
	s.subscribers.Range(func(key, _ any) bool {
		sub := key.(*localSubscription)
		select {
		case <-sub.done:
			return true
		case sub.events <- event:
		default:
			s.logger.Debug("subscriber channel full, dropping event",
				zap.String("target_id", event.Data.ID),
			)
		}
		return true
	})
}

func (s *LocalStore) calculateStatus(lastSeen time.Time) out.TargetStatus {
	status := valueobject.CalculateOnlineStatus(&lastSeen)
	switch status {
	case valueobject.StatusOnline:
		return out.StatusOnline
	case valueobject.StatusStale:
		return out.StatusStale
	case valueobject.StatusOffline:
		return out.StatusOffline
	default:
		return out.StatusUnknown
	}
}

func (s *LocalStore) cleanupLoop() {
	defer s.wg.Done()

	ticker := time.NewTicker(s.cleanupInterval)
	defer ticker.Stop()

	for {
		select {
		case <-s.done:
			return
		case <-ticker.C:
			s.cleanup()
		}
	}
}

func (s *LocalStore) cleanup() {
	threshold := time.Now().Add(-s.offlineTimeout)

	var deletedStatuses int
	s.statuses.Range(func(key, value any) bool {
		data := value.(*out.TargetStatusData)
		if data.LastSeen.Before(threshold) {
			s.statuses.Delete(key)
			deletedStatuses++
		}
		return true
	})

	if deletedStatuses > 0 {
		s.logger.Debug("cleanup completed",
			zap.Int("deleted_statuses", deletedStatuses),
		)
	}
}
