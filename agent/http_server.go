package agent

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"runtime"
	"runtime/pprof"
	"runtime/trace"
	"strconv"
	"time"
)

// HTTPServer provides standard pprof-compatible HTTP endpoints.
// Compatible with: go tool pprof http://localhost:6060/debug/pprof/heap
type HTTPServer struct {
	server *http.Server
	token  string
}

// StartHTTPServer starts an HTTP server with pprof-compatible endpoints.
// If token is empty, no authentication is required.
func (a *Agent) StartHTTPServer(port int, token string) error {
	mux := http.NewServeMux()

	h := &pprofHandler{token: token}

	// Standard pprof endpoints
	mux.HandleFunc("/debug/pprof/", h.index)
	mux.HandleFunc("/debug/pprof/profile", h.profile)
	mux.HandleFunc("/debug/pprof/heap", h.heap)
	mux.HandleFunc("/debug/pprof/goroutine", h.goroutine)
	mux.HandleFunc("/debug/pprof/allocs", h.allocs)
	mux.HandleFunc("/debug/pprof/block", h.block)
	mux.HandleFunc("/debug/pprof/mutex", h.mutex)
	mux.HandleFunc("/debug/pprof/threadcreate", h.threadcreate)
	mux.HandleFunc("/debug/pprof/trace", h.traceHandler)

	// Health check
	mux.HandleFunc("/health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("OK"))
	})

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", port),
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	a.mu.Lock()
	a.httpServer = &HTTPServer{
		server: srv,
		token:  token,
	}
	a.mu.Unlock()

	a.wg.Add(1)
	go func() {
		defer a.wg.Done()

		log.Printf("[Profer] HTTP pprof server listening on :%d", port)

		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			a.handleError(fmt.Errorf("http server: %w", err))
		}
	}()

	return nil
}

// StopHTTPServer gracefully stops the HTTP server.
func (a *Agent) StopHTTPServer(ctx context.Context) error {
	a.mu.Lock()
	hs := a.httpServer
	a.mu.Unlock()

	if hs == nil || hs.server == nil {
		return nil
	}

	return hs.server.Shutdown(ctx)
}

type pprofHandler struct {
	token string
}

func (h *pprofHandler) checkAuth(w http.ResponseWriter, r *http.Request) bool {
	if h.token == "" {
		return true
	}

	// Check header
	if r.Header.Get("X-Profer-Token") == h.token {
		return true
	}

	// Check Authorization header
	if r.Header.Get("Authorization") == "Bearer "+h.token {
		return true
	}

	// Check query param (for browser access)
	if r.URL.Query().Get("token") == h.token {
		return true
	}

	http.Error(w, "Unauthorized", http.StatusUnauthorized)
	return false
}

func (h *pprofHandler) index(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprintf(w, `<html>
<head><title>Profer pprof</title></head>
<body>
<h1>Profer pprof</h1>
<p>Compatible with <code>go tool pprof</code></p>
<ul>
<li><a href="/debug/pprof/profile?seconds=30">CPU profile</a> (30s)</li>
<li><a href="/debug/pprof/heap">Heap</a></li>
<li><a href="/debug/pprof/goroutine">Goroutine</a></li>
<li><a href="/debug/pprof/goroutine?debug=1">Goroutine (text)</a></li>
<li><a href="/debug/pprof/goroutine?debug=2">Goroutine (full)</a></li>
<li><a href="/debug/pprof/allocs">Allocs</a></li>
<li><a href="/debug/pprof/block">Block</a></li>
<li><a href="/debug/pprof/mutex">Mutex</a></li>
<li><a href="/debug/pprof/threadcreate">ThreadCreate</a></li>
<li><a href="/debug/pprof/trace?seconds=5">Trace</a> (5s)</li>
</ul>
<h2>Usage</h2>
<pre>
go tool pprof http://localhost:%d/debug/pprof/heap
go tool pprof http://localhost:%d/debug/pprof/profile?seconds=30
go tool trace http://localhost:%d/debug/pprof/trace?seconds=5
</pre>
</body>
</html>`, getPort(r), getPort(r), getPort(r))
}

func getPort(r *http.Request) int {
	host := r.Host
	for i := len(host) - 1; i >= 0; i-- {
		if host[i] == ':' {
			port, _ := strconv.Atoi(host[i+1:])
			return port
		}
	}
	return 6060
}

func (h *pprofHandler) profile(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}

	seconds := getSeconds(r, 30)
	if seconds > 300 {
		seconds = 300 // Max 5 minutes
	}

	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", "attachment; filename=profile.pb.gz")

	if err := pprof.StartCPUProfile(w); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer pprof.StopCPUProfile()

	select {
	case <-time.After(time.Duration(seconds) * time.Second):
	case <-r.Context().Done():
	}
}

func (h *pprofHandler) heap(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}

	// Force GC for accurate results
	if r.URL.Query().Get("gc") != "0" {
		runtime.GC()
	}

	h.writeProfile(w, r, "heap")
}

func (h *pprofHandler) goroutine(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}
	h.writeProfile(w, r, "goroutine")
}

func (h *pprofHandler) allocs(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}
	h.writeProfile(w, r, "allocs")
}

func (h *pprofHandler) block(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}
	h.writeProfile(w, r, "block")
}

func (h *pprofHandler) mutex(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}
	h.writeProfile(w, r, "mutex")
}

func (h *pprofHandler) threadcreate(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}
	h.writeProfile(w, r, "threadcreate")
}

func (h *pprofHandler) writeProfile(w http.ResponseWriter, r *http.Request, name string) {
	p := pprof.Lookup(name)
	if p == nil {
		http.Error(w, "profile not found", http.StatusNotFound)
		return
	}

	debug := getDebug(r)

	if debug > 0 {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	} else {
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=%s.pb.gz", name))
	}

	if err := p.WriteTo(w, debug); err != nil {
		// Can't write error to response body as headers are already sent
		log.Printf("[Profer] error writing profile %s: %v", name, err)
	}
}

func (h *pprofHandler) traceHandler(w http.ResponseWriter, r *http.Request) {
	if !h.checkAuth(w, r) {
		return
	}

	seconds := getSeconds(r, 5)
	if seconds > 60 {
		seconds = 60 // Max 1 minute for traces
	}

	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", "attachment; filename=trace.out")

	if err := trace.Start(w); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer trace.Stop()

	select {
	case <-time.After(time.Duration(seconds) * time.Second):
	case <-r.Context().Done():
	}
}

func getSeconds(r *http.Request, defaultVal int) int {
	s := r.URL.Query().Get("seconds")
	if s == "" {
		return defaultVal
	}
	v, err := strconv.Atoi(s)
	if err != nil || v <= 0 {
		return defaultVal
	}
	return v
}

func getDebug(r *http.Request) int {
	s := r.URL.Query().Get("debug")
	if s == "" {
		return 0
	}
	v, err := strconv.Atoi(s)
	if err != nil || v < 0 || v > 2 {
		return 0
	}
	return v
}
