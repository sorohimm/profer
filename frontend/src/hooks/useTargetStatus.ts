import { useCallback, useEffect, useRef, useState } from "react";

export type TargetStatus = "online" | "stale" | "offline" | "unknown";

export interface TargetStatusData {
  id: string;
  s: number;
  t: string;
  l: number;
  e?: string;
}

interface WebSocketMessage {
  type: "status";
  data: TargetStatusData;
}

const STATUS_MAP: Record<number, TargetStatus> = {
  0: "unknown",
  1: "online",
  2: "stale",
  3: "offline",
};

type StatusListener = (statuses: Record<string, TargetStatusData>) => void;
type ConnectionListener = (connected: boolean) => void;

class WebSocketManager {
  private ws: WebSocket | null = null;
  private statuses: Record<string, TargetStatusData> = {};
  private subscribedIds = new Set<string>();
  private statusListeners = new Set<StatusListener>();
  private connectionListeners = new Set<ConnectionListener>();
  private connected = false;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 10;
  private readonly baseReconnectDelay = 1000;
  private refCount = 0;

  connect() {
    this.refCount++;

    if (
      this.ws?.readyState === WebSocket.OPEN ||
      this.ws?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    this.doConnect();
  }

  private doConnect() {
    if (
      this.ws?.readyState === WebSocket.OPEN ||
      this.ws?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      this.connected = true;
      this.reconnectAttempts = 0;
      this.notifyConnectionListeners();

      if (this.subscribedIds.size > 0) {
        ws.send(
          JSON.stringify({
            type: "subscribe",
            targets: Array.from(this.subscribedIds),
          }),
        );
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg: WebSocketMessage = JSON.parse(event.data);
        if (msg.type === "status" && msg.data) {
          this.statuses = {
            ...this.statuses,
            [msg.data.id]: msg.data,
          };
          this.notifyStatusListeners();
        }
      } catch (e) {
        console.error("WebSocket message parse error:", e);
      }
    };

    ws.onclose = (event) => {
      this.ws = null;
      this.connected = false;
      this.notifyConnectionListeners();

      if (event.code === 1000 || this.refCount === 0) {
        return;
      }

      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        const delay = Math.min(
          this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts),
          30000,
        );
        this.reconnectAttempts++;
        this.reconnectTimeout = setTimeout(() => this.doConnect(), delay);
      }
    };

    ws.onerror = () => {
      ws.close();
    };

    this.ws = ws;
  }

  disconnect() {
    this.refCount = Math.max(0, this.refCount - 1);

    if (this.refCount === 0) {
      if (this.reconnectTimeout) {
        clearTimeout(this.reconnectTimeout);
        this.reconnectTimeout = null;
      }
      this.ws?.close(1000, "All components unmounted");
      this.ws = null;
      this.connected = false;
      this.reconnectAttempts = 0;
    }
  }

  subscribe(ids: string[]) {
    const newIds = ids.filter((id) => !this.subscribedIds.has(id));
    if (newIds.length === 0) return;

    newIds.forEach((id) => this.subscribedIds.add(id));

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "subscribe",
          targets: newIds,
        }),
      );
    }
  }

  unsubscribe(ids: string[]) {
    const toRemove = ids.filter((id) => this.subscribedIds.has(id));
    if (toRemove.length === 0) return;

    toRemove.forEach((id) => this.subscribedIds.delete(id));

    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: "unsubscribe",
          targets: toRemove,
        }),
      );
    }
  }

  addStatusListener(listener: StatusListener) {
    this.statusListeners.add(listener);

    listener(this.statuses);
  }

  removeStatusListener(listener: StatusListener) {
    this.statusListeners.delete(listener);
  }

  addConnectionListener(listener: ConnectionListener) {
    this.connectionListeners.add(listener);

    listener(this.connected);
  }

  removeConnectionListener(listener: ConnectionListener) {
    this.connectionListeners.delete(listener);
  }

  getStatuses() {
    return this.statuses;
  }

  isConnected() {
    return this.connected;
  }

  private notifyStatusListeners() {
    this.statusListeners.forEach((listener) => listener(this.statuses));
  }

  private notifyConnectionListeners() {
    this.connectionListeners.forEach((listener) => listener(this.connected));
  }
}

const wsManager = new WebSocketManager();

export function useTargetStatus(targetIds: string[]) {
  const [statuses, setStatuses] = useState<Record<string, TargetStatusData>>(
    () => wsManager.getStatuses(),
  );
  const [connected, setConnected] = useState(() => wsManager.isConnected());
  const prevTargetIdsRef = useRef<string[]>([]);

  useEffect(() => {
    wsManager.connect();

    const statusListener = (newStatuses: Record<string, TargetStatusData>) => {
      setStatuses(newStatuses);
    };
    const connectionListener = (newConnected: boolean) => {
      setConnected(newConnected);
    };

    wsManager.addStatusListener(statusListener);
    wsManager.addConnectionListener(connectionListener);

    return () => {
      wsManager.removeStatusListener(statusListener);
      wsManager.removeConnectionListener(connectionListener);
      wsManager.disconnect();
    };
  }, []);

  useEffect(() => {
    const currentIds = new Set(targetIds);
    const prevIds = new Set(prevTargetIdsRef.current);

    const toSubscribe = targetIds.filter((id) => !prevIds.has(id));

    const toUnsubscribe = prevTargetIdsRef.current.filter(
      (id) => !currentIds.has(id),
    );

    if (toUnsubscribe.length > 0) {
      wsManager.unsubscribe(toUnsubscribe);
    }
    if (toSubscribe.length > 0) {
      wsManager.subscribe(toSubscribe);
    }

    prevTargetIdsRef.current = targetIds;
  }, [targetIds]);

  const getStatus = useCallback(
    (id: string): TargetStatus => {
      const data = statuses[id];
      if (!data) return "unknown";
      return STATUS_MAP[data.s] || "unknown";
    },
    [statuses],
  );

  const getStatusData = useCallback(
    (id: string): TargetStatusData | null => {
      return statuses[id] || null;
    },
    [statuses],
  );

  return {
    statuses,
    connected,
    getStatus,
    getStatusData,
  };
}

export function useSmartTicker(timestamp: string | undefined): string {
  const [elapsed, setElapsed] = useState("");

  useEffect(() => {
    if (!timestamp) {
      setElapsed("");
      return;
    }

    const updateElapsed = () => {
      const date = new Date(timestamp);
      const now = Date.now();
      const diffMs = now - date.getTime();
      const diffSec = Math.floor(diffMs / 1000);

      if (diffSec < 5) {
        setElapsed("just now");
      } else if (diffSec < 60) {
        setElapsed(`${diffSec}s ago`);
      } else if (diffSec < 3600) {
        const mins = Math.floor(diffSec / 60);
        setElapsed(`${mins}m ago`);
      } else if (diffSec < 86400) {
        const hours = Math.floor(diffSec / 3600);
        setElapsed(`${hours}h ago`);
      } else {
        const days = Math.floor(diffSec / 86400);
        setElapsed(`${days}d ago`);
      }
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);

    return () => clearInterval(interval);
  }, [timestamp]);

  return elapsed;
}
