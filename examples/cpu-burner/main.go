package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math"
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
	anomalyInterval = 5 * time.Minute
	anomalyDuration = 2 * time.Minute
)

var (
	isAnomalyActive bool
	anomalyMu       sync.RWMutex
)

func main() {
	log.SetFlags(log.Ldate | log.Ltime | log.Lmicroseconds)

	token := utils.GetEnv("PROFER_TOKEN", "test-token-12345")
	grpcPort := utils.GetEnvInt("PROFER_GRPC_PORT", 6060)
	httpPort := utils.GetEnvInt("HTTP_PORT", 8080)

	log.Printf("[STATUS] CPU Burner service starting")
	log.Printf("[CONFIG] gRPC port: %d, HTTP port: %d", grpcPort, httpPort)

	profiler := agent.Configure("cpu-burner").
		PullOn(grpcPort, token).
		Label("env", utils.GetEnv("ENV", "development")).
		Label("anomaly", "cpu-spike").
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
	time.Sleep(30 * time.Second)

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

	log.Println("[STATUS] Starting Anomaly: CPU Spike - CalculatePi")

	numCPU := runtime.NumCPU()
	for i := 0; i < numCPU; i++ {
		go calculatePi(i)
	}
}

func stopAnomaly() {
	anomalyMu.Lock()
	isAnomalyActive = false
	anomalyMu.Unlock()

	log.Println("[STATUS] Stopping Anomaly: CPU Spike ended")
}

func calculatePi(workerID int) {
	log.Printf("[WORKER-%d] Starting Pi calculation", workerID)

	iterations := 0
	pi := 0.0
	sign := 1.0

	for {
		anomalyMu.RLock()
		active := isAnomalyActive
		anomalyMu.RUnlock()

		if !active {
			log.Printf("[WORKER-%d] Stopping after %d iterations, Pi ≈ %.10f",
				workerID, iterations, pi*4)
			return
		}

		for j := 0; j < 10000000; j++ {
			pi += sign / float64(2*iterations+1)
			sign = -sign
			iterations++
		}

		for j := 0; j < 100000; j++ {
			_ = math.Sin(float64(j)) * math.Cos(float64(j)) * math.Tan(float64(j%90+1))
			_ = math.Sqrt(float64(j + 1))
			_ = math.Log(float64(j + 1))
		}
	}
}

func healthHandler(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte("OK"))
}

func statusHandler(w http.ResponseWriter, _ *http.Request) {
	anomalyMu.RLock()
	active := isAnomalyActive
	anomalyMu.RUnlock()

	status := "normal"
	if active {
		status = "anomaly"
	}

	w.Header().Set("Content-Type", "application/json")
	fmt.Fprintf(w, `{"service":"cpu-burner","status":"%s","anomaly_active":%t}`, status, active)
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
