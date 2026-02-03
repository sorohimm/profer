package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"runtime"
	"strconv"
	"syscall"
	"time"

	"github.com/sorohimm/profer/agent"
	"github.com/sorohimm/profer/examples/utils"
)

func main() {
	log.SetFlags(log.Ldate | log.Ltime | log.Lmicroseconds)

	token := utils.GetEnv("PROFER_TOKEN", "test-token-12345")
	grpcPort := utils.GetEnvInt("PROFER_GRPC_PORT", 6060)
	httpPort := utils.GetEnvInt("HTTP_PORT", 8080)

	log.Printf("[STATUS] Profiling Tester service starting")
	log.Printf("[CONFIG] gRPC port: %d, HTTP port: %d", grpcPort, httpPort)

	profiler := agent.Configure("profiling-tester").
		PullOn(grpcPort, token).
		Label("env", utils.GetEnv("ENV", "development")).
		OnError(func(err error) {
			log.Printf("[PROFER] Error: %v", err)
		}).
		MustStart()

	defer profiler.Stop()

	log.Printf("[PROFER] gRPC server listening on :%d", grpcPort)

	mux := http.NewServeMux()
	mux.HandleFunc("/cpu", handleCPU)
	mux.HandleFunc("/memory", handleMemory)
	mux.HandleFunc("/allocs", handleAllocs)
	mux.HandleFunc("/goroutines", handleGoroutines)
	mux.HandleFunc("/block", handleBlock)
	mux.HandleFunc("/mutex", handleMutex)
	mux.HandleFunc("/threads", handleThreads)
	mux.HandleFunc("/trace", handleTrace)
	mux.HandleFunc("/reset", handleReset)
	mux.HandleFunc("/status", handleStatus)

	server := &http.Server{
		Addr:    fmt.Sprintf(":%d", httpPort),
		Handler: mux,
	}

	go func() {
		log.Printf("[STATUS] HTTP server listening on :%d", httpPort)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("[ERROR] HTTP server: %v", err)
		}
	}()

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, syscall.SIGINT, syscall.SIGTERM)
	<-sig
	log.Println("[STATUS] Shutting down")
}

func handleCPU(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	iterations := intParam(r, "iterations", 10_000_000)
	go cpuHot(iterations)
	writeJSON(w, map[string]any{"status": "started", "iterations": iterations})
}

func handleMemory(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	size := intParam(r, "size", 1048576)
	count := intParam(r, "count", 10)
	retain := r.URL.Query().Get("retain") != "false"

	if retain {
		allocateAndRetain(size, count)
		writeJSON(w, map[string]any{"status": "retained", "size": size, "count": count})
	} else {
		go allocateAndRelease(size, count)
		writeJSON(w, map[string]any{"status": "released", "size": size, "count": count})
	}
}

func handleAllocs(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	count := intParam(r, "count", 1_000_000)
	go manySmallAllocs(count)
	writeJSON(w, map[string]any{"status": "started", "count": count})
}

func handleGoroutines(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	count := intParam(r, "count", 100)
	spawnIdleGoroutines(count)
	writeJSON(w, map[string]any{"status": "spawned", "count": count})
}

func handleBlock(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	readers := intParam(r, "readers", 10)
	delay := durationParam(r, "delay", 100*time.Millisecond)
	go blockOnChannel(readers, delay)
	writeJSON(w, map[string]any{"status": "started", "readers": readers, "delay": delay.String()})
}

func handleMutex(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	goroutines := intParam(r, "goroutines", 50)
	hold := durationParam(r, "hold", 10*time.Millisecond)
	go mutexContention(goroutines, hold)
	writeJSON(w, map[string]any{"status": "started", "goroutines": goroutines, "hold": hold.String()})
}

func handleThreads(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	count := intParam(r, "count", 5)
	go spawnOSThreads(count)
	writeJSON(w, map[string]any{"status": "started", "count": count})
}

func handleTrace(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	duration := durationParam(r, "duration", 2*time.Second)
	go traceActivity(duration)
	writeJSON(w, map[string]any{"status": "started", "duration": duration.String()})
}

func handleReset(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}
	resetAll()
	writeJSON(w, map[string]any{"status": "reset"})
}

func handleStatus(w http.ResponseWriter, _ *http.Request) {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	writeJSON(w, map[string]any{
		"goroutines":   runtime.NumGoroutine(),
		"heap_alloc":   m.HeapAlloc,
		"heap_inuse":   m.HeapInuse,
		"heap_objects": m.HeapObjects,
		"num_gc":       m.NumGC,
	})
}

func intParam(r *http.Request, key string, defaultVal int) int {
	s := r.URL.Query().Get(key)
	if s == "" {
		return defaultVal
	}
	v, err := strconv.Atoi(s)
	if err != nil {
		return defaultVal
	}
	return v
}

func durationParam(r *http.Request, key string, defaultVal time.Duration) time.Duration {
	s := r.URL.Query().Get(key)
	if s == "" {
		return defaultVal
	}
	d, err := time.ParseDuration(s)
	if err != nil {
		return defaultVal
	}
	return d
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("[ERROR] write response: %v", err)
	}
}
