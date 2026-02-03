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
	"sync/atomic"
	"syscall"
	"time"

	"github.com/sorohimm/profer/agent"
	"github.com/sorohimm/profer/examples/utils"
)

const (
	anomalyInterval    = 10 * time.Minute
	anomalyDuration    = 2 * time.Minute
	numBlockedRoutines = 50
)

var (
	isAnomalyActive int32
	contentionMutex sync.Mutex
	blockedCount    int32
)

func main() {
	log.SetFlags(log.Ldate | log.Ltime | log.Lmicroseconds)

	token := utils.GetEnv("PROFER_TOKEN", "test-token-12345")
	grpcPort := utils.GetEnvInt("PROFER_GRPC_PORT", 6060)
	httpPort := utils.GetEnvInt("HTTP_PORT", 8080)

	log.Printf("[STATUS] Deadlock Simulator service starting")
	log.Printf("[CONFIG] gRPC port: %d, HTTP port: %d", grpcPort, httpPort)

	profiler := agent.Configure("deadlock-simulator").
		PullOn(grpcPort, token).
		Label("env", utils.GetEnv("ENV", "development")).
		Label("anomaly", "mutex-contention").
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
	time.Sleep(60 * time.Second)

	for {
		startAnomaly()
		time.Sleep(anomalyInterval)
	}
}

func startAnomaly() {
	atomic.StoreInt32(&isAnomalyActive, 1)
	atomic.StoreInt32(&blockedCount, 0)

	log.Println("[STATUS] Starting Anomaly: Mutex Contention - criticalSectionLock")

	var wg sync.WaitGroup
	wg.Add(1)

	go func() {
		defer wg.Done()
		criticalSectionLock()
	}()

	time.Sleep(100 * time.Millisecond)

	for i := 0; i < numBlockedRoutines; i++ {
		go blockedWorker(i)
	}

	time.Sleep(500 * time.Millisecond)
	log.Printf("[STATUS] %d goroutines now blocked on mutex", atomic.LoadInt32(&blockedCount))

	time.Sleep(anomalyDuration)

	atomic.StoreInt32(&isAnomalyActive, 0)
	log.Println("[STATUS] Stopping Anomaly: Mutex Contention ending, releasing lock")

	wg.Wait()

	time.Sleep(1 * time.Second)
	log.Printf("[STATUS] Anomaly ended, goroutines released")
}

func criticalSectionLock() {
	log.Println("[HOLDER] Acquiring critical section lock")
	contentionMutex.Lock()
	defer contentionMutex.Unlock()

	log.Println("[HOLDER] Lock acquired, holding for anomaly duration")

	for atomic.LoadInt32(&isAnomalyActive) == 1 {
		time.Sleep(100 * time.Millisecond)
	}

	log.Println("[HOLDER] Anomaly ended, releasing lock")
}

func blockedWorker(id int) {
	atomic.AddInt32(&blockedCount, 1)
	log.Printf("[WORKER-%d] Waiting for critical section lock", id)

	startWait := time.Now()
	contentionMutex.Lock()
	waitDuration := time.Since(startWait)
	defer contentionMutex.Unlock()

	atomic.AddInt32(&blockedCount, -1)
	log.Printf("[WORKER-%d] Acquired lock after %v, doing work", id, waitDuration)

	time.Sleep(10 * time.Millisecond)
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
}

func statusHandler(w http.ResponseWriter, _ *http.Request) {
	active := atomic.LoadInt32(&isAnomalyActive) == 1
	blocked := atomic.LoadInt32(&blockedCount)

	status := "normal"
	if active {
		status = "anomaly"
	}

	w.Header().Set("Content-Type", "application/json")
	fmt.Fprintf(w,
		`{"service":"deadlock-simulator","status":"%s","anomaly_active":%t,"blocked_goroutines":%d,"num_goroutine":%d}`,
		status, active, blocked, runtime.NumGoroutine())
}

func triggerHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	if atomic.LoadInt32(&isAnomalyActive) == 1 {
		_, _ = w.Write([]byte("Anomaly already active"))
		return
	}

	log.Println("[STATUS] Manual trigger received")
	go startAnomaly()

	_, _ = w.Write([]byte("Anomaly triggered"))
}
