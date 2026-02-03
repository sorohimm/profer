package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math/rand"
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

func main() {
	serverURL := utils.GetEnv("PROFER_ENDPOINT", "localhost:9090")
	token := utils.GetEnv("PROFER_API_KEY", "test-token-12345")
	httpPort := utils.GetEnvInt("HTTP_PORT", 8081)

	profiler := agent.Configure("push-example").
		PushTo(serverURL, token).
		Label("env", utils.GetEnv("ENV", "development")).
		Label("version", "1.0.0").
		OnError(func(err error) {
			log.Printf("[PROFER] Error: %v", err)
		}).
		MustStart()

	defer profiler.Stop()

	log.Printf("[PROFER] Push-mode enabled, sending to %s", serverURL)

	mux := http.NewServeMux()
	mux.HandleFunc("/", handleRoot)
	mux.HandleFunc("/heavy", handleHeavyComputation)
	mux.HandleFunc("/alloc", handleMemoryAllocation)
	mux.HandleFunc("/goroutines", handleGoroutines)
	mux.HandleFunc("/health", handleHealth)

	server := &http.Server{
		Addr:    fmt.Sprintf(":%d", httpPort),
		Handler: mux,
	}

	go func() {
		log.Printf("[HTTP] Server listening on :%d", httpPort)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Server error: %v", err)
		}
	}()

	ctx, cancel := context.WithCancel(context.Background())
	go runBackgroundWorkload(ctx)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("Shutting down...")
	cancel()

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shutdownCancel()
	_ = server.Shutdown(shutdownCtx)
}

func handleRoot(w http.ResponseWriter, _ *http.Request) {
	fmt.Fprintf(w, "Push Example Service\n\n")
	fmt.Fprintf(w, "Endpoints:\n")
	fmt.Fprintf(w, "  GET /heavy      - CPU-intensive operation\n")
	fmt.Fprintf(w, "  GET /alloc      - Memory allocation\n")
	fmt.Fprintf(w, "  GET /goroutines - Spawn goroutines\n")
	fmt.Fprintf(w, "  GET /health     - Health check\n")
}

func handleHeavyComputation(w http.ResponseWriter, _ *http.Request) {
	start := time.Now()

	result := 0
	for i := 0; i < 10000000; i++ {
		result += i * i
	}

	fmt.Fprintf(w, "Computed: %d in %v\n", result, time.Since(start))
}

func handleMemoryAllocation(w http.ResponseWriter, _ *http.Request) {
	data := make([][]byte, 100)
	for i := range data {
		data[i] = make([]byte, 1024*10)
		for j := range data[i] {
			data[i][j] = byte(rand.Intn(256))
		}
	}

	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)

	fmt.Fprintf(w, "Allocated %d slices\n", len(data))
	fmt.Fprintf(w, "HeapAlloc: %d MB\n", ms.HeapAlloc/1024/1024)
}

func handleGoroutines(w http.ResponseWriter, _ *http.Request) {
	var wg sync.WaitGroup
	count := 100

	for i := 0; i < count; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			time.Sleep(time.Duration(rand.Intn(100)) * time.Millisecond)
		}()
	}

	wg.Wait()
	fmt.Fprintf(w, "Spawned and completed %d goroutines\n", count)
	fmt.Fprintf(w, "Current goroutines: %d\n", runtime.NumGoroutine())
}

func handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	fmt.Fprint(w, "OK")
}

func runBackgroundWorkload(ctx context.Context) {
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			go func() {
				sum := 0
				for i := 0; i < 1000000; i++ {
					sum += i
				}
				_ = sum

				data := make([]byte, 1024*100)
				for i := range data {
					data[i] = byte(i % 256)
				}
				_ = data
			}()
		}
	}
}
