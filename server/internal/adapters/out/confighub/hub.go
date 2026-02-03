package confighub

import (
	"sync"

	"github.com/sorohimm/profer/server/internal/ports/out"
)

type Hub struct {
	subscribers map[string][]*subscription
	mu          sync.RWMutex
}

func New() *Hub {
	return &Hub{
		subscribers: make(map[string][]*subscription),
	}
}

func (h *Hub) Subscribe(targetID string) out.ConfigSubscription {
	sub := &subscription{
		targetID: targetID,
		events:   make(chan out.ConfigEvent, 8),
		hub:      h,
	}

	h.mu.Lock()
	h.subscribers[targetID] = append(h.subscribers[targetID], sub)
	h.mu.Unlock()

	return sub
}

func (h *Hub) Publish(targetID string) {
	h.mu.RLock()
	subs := h.subscribers[targetID]
	h.mu.RUnlock()

	event := out.ConfigEvent{TargetID: targetID}
	for _, sub := range subs {
		select {
		case sub.events <- event:
		default:
		}
	}
}

func (h *Hub) remove(sub *subscription) {
	h.mu.Lock()
	defer h.mu.Unlock()

	subs := h.subscribers[sub.targetID]
	for i, s := range subs {
		if s == sub {
			h.subscribers[sub.targetID] = append(subs[:i], subs[i+1:]...)
			break
		}
	}

	if len(h.subscribers[sub.targetID]) == 0 {
		delete(h.subscribers, sub.targetID)
	}
}

type subscription struct {
	events   chan out.ConfigEvent
	hub      *Hub
	targetID string
	once     sync.Once
}

func (s *subscription) Events() <-chan out.ConfigEvent {
	return s.events
}

func (s *subscription) Close() {
	s.once.Do(func() {
		s.hub.remove(s)
		close(s.events)
	})
}
