package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"runtime"
	"sync"
	"syscall"
	"time"

	"github.com/sorohimm/profer/agent"
	"github.com/sorohimm/profer/examples/utils"
)

const (
	anomalyInterval = 3 * time.Minute
	anomalyDuration = 1 * time.Minute
	allocationSize  = 500 * 1024 * 1024
)

var (
	isAnomalyActive bool
	anomalyMu       sync.RWMutex
	heldMemory      [][]byte
	memoryMu        sync.Mutex
)

func main() {
	log.SetFlags(log.Ldate | log.Ltime | log.Lmicroseconds)

	token := utils.GetEnv("PROFER_TOKEN", "test-token-12345")
	grpcPort := utils.GetEnvInt("PROFER_GRPC_PORT", 6060)
	httpPort := utils.GetEnvInt("HTTP_PORT", 8080)

	log.Printf("[STATUS] Memory Leaker service starting")
	log.Printf("[CONFIG] gRPC port: %d, HTTP port: %d", grpcPort, httpPort)

	profiler := agent.Configure("memory-leaker").
		PullOn(grpcPort, token).
		Label("env", utils.GetEnv("ENV", "development")).
		Label("anomaly", "memory-spike").
		OnError(func(err error) {
			log.Printf("[PROFER] Error: %v", err)
		}).
		MustStart()

	defer profiler.Stop()

	log.Printf("[PROFER] gRPC server listening on :%d", grpcPort)

	mux := http.NewServeMux()
	mux.HandleFunc("/health", healthHandler)
	mux.HandleFunc("/status", statusHandler)
	mux.HandleFunc("/trigger", triggerHandler)
	mux.HandleFunc("/memstats", memstatsHandler)

	server := &http.Server{
		Addr:    fmt.Sprintf(":%d", httpPort),
		Handler: mux,
	}

	go func() {
		log.Printf("[STATUS] HTTP server listening on :%d", httpPort)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("[ERROR] Failed to start server: %v", err)
		}
	}()

	go anomalyLoop()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("[STATUS] Shutting down...")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = server.Shutdown(ctx)
}

func anomalyLoop() {
	time.Sleep(45 * time.Second)

	for {
		startAnomaly()
		time.Sleep(anomalyDuration)
		stopAnomaly()
		time.Sleep(anomalyInterval - anomalyDuration)
	}
}

func startAnomaly() {
	anomalyMu.Lock()
	isAnomalyActive = true
	anomalyMu.Unlock()

	log.Println("[STATUS] Starting Anomaly: Memory Spike - allocateMemory")
	allocateMemory()
}

func stopAnomaly() {
	log.Println("[STATUS] Releasing memory and triggering GC")
	releaseMemory()

	anomalyMu.Lock()
	isAnomalyActive = false
	anomalyMu.Unlock()

	log.Println("[STATUS] Stopping Anomaly: Memory Spike ended")
	logMemStats()
}

func allocateMemory() {
	memoryMu.Lock()
	defer memoryMu.Unlock()

	chunkSize := 10 * 1024 * 1024
	numChunks := allocationSize / chunkSize

	log.Printf("[ALLOC] Allocating %d chunks of %dMB each", numChunks, chunkSize/(1024*1024))

	heldMemory = make([][]byte, numChunks)

	for i := 0; i < numChunks; i++ {
		chunk := make([]byte, chunkSize)

		for j := 0; j < len(chunk); j += 4096 {
			chunk[j] = byte(i % 256)
		}

		heldMemory[i] = chunk

		if (i+1)%10 == 0 {
			log.Printf("[ALLOC] Allocated %dMB / %dMB",
				(i+1)*chunkSize/(1024*1024),
				allocationSize/(1024*1024))
		}
	}

	logMemStats()
}

func releaseMemory() {
	memoryMu.Lock()
	defer memoryMu.Unlock()

	log.Println("[GC] Releasing held memory")
	heldMemory = nil

	runtime.GC()
	runtime.GC()

	log.Println("[GC] Garbage collection completed")
}

func logMemStats() {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	log.Printf("[MEMSTATS] Alloc: %dMB, TotalAlloc: %dMB, Sys: %dMB, NumGC: %d",
		m.Alloc/(1024*1024),
		m.TotalAlloc/(1024*1024),
		m.Sys/(1024*1024),
		m.NumGC)
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
}

func statusHandler(w http.ResponseWriter, _ *http.Request) {
	anomalyMu.RLock()
	active := isAnomalyActive
	anomalyMu.RUnlock()

	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	status := "normal"
	if active {
		status = "anomaly"
	}

	w.Header().Set("Content-Type", "application/json")
	fmt.Fprintf(w,
		`{"service":"memory-leaker","status":"%s","anomaly_active":%t,"alloc_mb":%d,"sys_mb":%d}`,
		status, active, m.Alloc/(1024*1024), m.Sys/(1024*1024))
}

func memstatsHandler(w http.ResponseWriter, _ *http.Request) {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	w.Header().Set("Content-Type", "application/json")
	fmt.Fprintf(w, `{
		"alloc_mb": %d,
		"total_alloc_mb": %d,
		"sys_mb": %d,
		"num_gc": %d,
		"heap_objects": %d,
		"heap_alloc_mb": %d,
		"heap_sys_mb": %d,
		"heap_idle_mb": %d,
		"heap_inuse_mb": %d
	}`,
		m.Alloc/(1024*1024),
		m.TotalAlloc/(1024*1024),
		m.Sys/(1024*1024),
		m.NumGC,
		m.HeapObjects,
		m.HeapAlloc/(1024*1024),
		m.HeapSys/(1024*1024),
		m.HeapIdle/(1024*1024),
		m.HeapInuse/(1024*1024))
}

func triggerHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	anomalyMu.RLock()
	active := isAnomalyActive
	anomalyMu.RUnlock()

	if active {
		_, _ = w.Write([]byte("Anomaly already active"))
		return
	}

	log.Println("[STATUS] Manual trigger received")
	go func() {
		startAnomaly()
		time.Sleep(anomalyDuration)
		stopAnomaly()
	}()

	_, _ = w.Write([]byte("Anomaly triggered"))
}
