package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"go.uber.org/zap"

	"github.com/sorohimm/profer/server/internal/ports/out"
	"github.com/sorohimm/profer/server/pkg/logger"
)

const (
	pingInterval      = 30 * time.Second
	readDeadline      = 60 * time.Second
	readLimit         = 4096
	writeDeadline     = 10 * time.Second
	sendStatusTimeout = 5 * time.Second
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true
	},
}

type WebSocketMessage struct {
	Type    string   `json:"type"`
	Targets []string `json:"targets,omitempty"`
}

type WebSocketHandler struct {
	store         out.StatusStore
	logger        *logger.Logger
	connections   sync.Map
	batchInterval time.Duration
}

type wsConnection struct {
	conn          *websocket.Conn
	subscriptions map[string]bool
	sendChan      chan []byte
	done          chan struct{}
	closeOnce     sync.Once
	mu            sync.RWMutex
}

func (wsc *wsConnection) close() {
	wsc.closeOnce.Do(func() {
		close(wsc.done)
	})
}

func NewWebSocketHandler(store out.StatusStore, log *logger.Logger) *WebSocketHandler {
	if log == nil {
		log = logger.NewNop()
	}

	h := &WebSocketHandler{
		store:         store,
		logger:        log,
		batchInterval: 500 * time.Millisecond,
	}

	return h
}

func (h *WebSocketHandler) Start(ctx context.Context) error {
	subscription, err := h.store.Subscribe(ctx)
	if err != nil {
		return err
	}

	go h.eventDispatcher(ctx, subscription)
	return nil
}

func (h *WebSocketHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		h.logger.Error("websocket upgrade failed", zap.Error(err))
		return
	}

	wsc := &wsConnection{
		conn:          conn,
		subscriptions: make(map[string]bool),
		sendChan:      make(chan []byte, 100),
		done:          make(chan struct{}),
	}

	h.connections.Store(conn, wsc)

	h.logger.Debug("websocket: client connected",
		zap.String("remote_addr", r.RemoteAddr),
	)

	go h.writer(wsc)

	h.reader(wsc)

	h.connections.Delete(conn)
	wsc.close()
	conn.Close()

	h.logger.Debug("websocket: client disconnected",
		zap.String("remote_addr", r.RemoteAddr),
	)
}

func (h *WebSocketHandler) reader(wsc *wsConnection) {
	defer wsc.close()

	wsc.conn.SetReadLimit(readLimit)
	wsc.conn.SetReadDeadline(time.Now().Add(readDeadline))
	wsc.conn.SetPongHandler(func(string) error {
		wsc.conn.SetReadDeadline(time.Now().Add(readDeadline))
		return nil
	})

	for {
		_, message, err := wsc.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(
				err,
				websocket.CloseGoingAway,
				websocket.CloseAbnormalClosure,
			) {
				h.logger.Debug("websocket: read error", zap.Error(err))
			}
			return
		}

		var msg WebSocketMessage
		if err := json.Unmarshal(message, &msg); err != nil {
			h.logger.Debug("websocket: invalid message", zap.Error(err))
			continue
		}

		h.handleMessage(wsc, msg)
	}
}

func (_ *WebSocketHandler) writer(wsc *wsConnection) {
	ticker := time.NewTicker(pingInterval)
	defer ticker.Stop()

	for {
		select {
		case <-wsc.done:
			return
		case message, ok := <-wsc.sendChan:
			if !ok {
				return
			}
			wsc.conn.SetWriteDeadline(time.Now().Add(writeDeadline))
			if err := wsc.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}
		case <-ticker.C:
			wsc.conn.SetWriteDeadline(time.Now().Add(writeDeadline))
			if err := wsc.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (h *WebSocketHandler) handleMessage(wsc *wsConnection, msg WebSocketMessage) {
	switch msg.Type {
	case "subscribe":
		h.handleSubscribe(wsc, msg.Targets)
	case "unsubscribe":
		h.handleUnsubscribe(wsc, msg.Targets)
	}
}

func (h *WebSocketHandler) handleSubscribe(wsc *wsConnection, targetIDs []string) {
	if len(targetIDs) == 0 {
		return
	}

	wsc.mu.Lock()
	for _, id := range targetIDs {
		wsc.subscriptions[id] = true
	}
	wsc.mu.Unlock()

	ctx, cancel := context.WithTimeout(context.Background(), sendStatusTimeout)
	defer cancel()

	for _, targetID := range targetIDs {
		status, err := h.store.GetStatus(ctx, targetID)
		if err != nil {
			h.logger.Error("websocket: failed to get status",
				zap.String("target_id", targetID),
				zap.Error(err),
			)
			continue
		}
		if status == nil {
			continue
		}

		msg := struct {
			Data *out.TargetStatusData `json:"data"`
			Type string                `json:"type"`
		}{
			Type: "status",
			Data: status,
		}
		data, err := json.Marshal(msg)
		if err != nil {
			continue
		}
		select {
		case wsc.sendChan <- data:
		default:
		}
	}

	h.logger.Debug("websocket: subscribed",
		zap.Int("count", len(targetIDs)),
	)
}

func (h *WebSocketHandler) handleUnsubscribe(wsc *wsConnection, targetIDs []string) {
	if len(targetIDs) == 0 {
		return
	}

	wsc.mu.Lock()
	for _, id := range targetIDs {
		delete(wsc.subscriptions, id)
	}
	wsc.mu.Unlock()

	h.logger.Debug("websocket: unsubscribed",
		zap.Int("count", len(targetIDs)),
	)
}

func (h *WebSocketHandler) eventDispatcher(ctx context.Context, subscription out.Subscription) {
	defer subscription.Close()

	events := subscription.Events()

	batch := make(map[string]*out.TargetStatusData)
	ticker := time.NewTicker(h.batchInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case event, ok := <-events:
			if !ok {
				return
			}
			batch[event.Data.ID] = &event.Data
		case <-ticker.C:
			if len(batch) == 0 {
				continue
			}
			h.dispatchBatch(batch)
			batch = make(map[string]*out.TargetStatusData)
		}
	}
}

func (h *WebSocketHandler) dispatchBatch(batch map[string]*out.TargetStatusData) {
	h.connections.Range(func(key, value any) bool {
		wsc := value.(*wsConnection)

		wsc.mu.RLock()
		defer wsc.mu.RUnlock()

		for id, status := range batch {
			if !wsc.subscriptions[id] {
				continue
			}

			msg := struct {
				Data *out.TargetStatusData `json:"data"`
				Type string                `json:"type"`
			}{
				Type: "status",
				Data: status,
			}
			data, err := json.Marshal(msg)
			if err != nil {
				continue
			}

			select {
			case wsc.sendChan <- data:
			default:
			}
		}

		return true
	})
}

func (h *WebSocketHandler) ActiveConnections() int {
	count := 0
	h.connections.Range(func(_, _ any) bool {
		count++
		return true
	})
	return count
}
