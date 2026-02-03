# Profer Agent

Go library for collecting and sending pprof profiles to a Profer server.

## Installation

```bash
go get github.com/sorohimm/profer/agent
```

## Quick Start

```go
package main

import "github.com/sorohimm/profer/agent"

func main() {
    profiler := agent.Configure("my-service").
        PushTo("localhost:9090", "your-api-token").
        Label("env", "production").
        MustStart()

    defer profiler.Stop()

    // Your application code...
}
```

## Modes

### Push Mode

Agent actively sends profiles to the server. Best for most deployments.

```go
agent.Configure("my-service").
    PushTo("profer.example.com:9090", "api-token").
    MustStart()
```

### Pull Mode

Agent exposes a gRPC server, and Profer server fetches profiles on demand. Useful when agents can't initiate outbound connections.

```go
agent.Configure("my-service").
    PullOn(6060, "shared-secret").
    MustStart()
```

### Local Development (HTTP pprof)

For local development, use `PullLocal()` which starts an HTTP server with standard pprof endpoints. No authentication required.

```go
// In your application
profiler := agent.PullLocal(6060).MustStart()
defer profiler.Stop()
```

Then use standard pprof tools:

```bash
# Open in browser
go tool pprof http://localhost:6060/debug/pprof/heap

# Collect CPU profile
go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30

# View goroutine stacks
curl http://localhost:6060/debug/pprof/goroutine?debug=2

# Collect trace
go tool trace http://localhost:6060/debug/pprof/trace?seconds=5
```

Or use the `profer` CLI:

```bash
# Install
go install github.com/sorohimm/profer/cli/profer@latest

# Collect profiles
profer localhost:6060           # Open pprof index in browser
profer cpu localhost:6060       # CPU profile → go tool pprof
profer heap localhost:6060      # Heap profile
profer goroutine localhost:6060 # Goroutine stacks
profer trace localhost:6060     # Execution trace
```

### HTTP Server (Custom Port)

Add HTTP pprof server alongside push/pull modes:

```go
agent.Configure("my-service").
    PushTo("server:9090", "token").
    WithHTTP(6060, "").  // HTTP on port 6060, no auth
    MustStart()
```

## Profile Types

| Type | Description | Runtime Setting |
|------|-------------|-----------------|
| `cpu` | CPU usage sampling | `runtime.SetCPUProfileRate` |
| `heap` | Memory allocations (in-use) | `runtime.MemProfileRate` |
| `allocs` | All memory allocations | `runtime.MemProfileRate` |
| `goroutine` | Goroutine stack traces | — |
| `block` | Blocking operations | `runtime.SetBlockProfileRate` |
| `mutex` | Mutex contention | `runtime.SetMutexProfileFraction` |
| `threadcreate` | OS thread creation | — |
| `trace` | Execution trace | — |

## Builder API

### Basic Configuration

```go
agent.Configure("service-name").  // Required: service name
    PushTo(url, token).           // Push mode: server URL and API token
    // OR
    PullOn(port, token).          // Pull mode: listen port and auth token
    MustStart()
```

### Labels

Add metadata to profiles for filtering in the UI:

```go
agent.Configure("api-gateway").
    PushTo(url, token).
    Label("env", "production").
    Label("region", "us-east-1").
    Label("version", "v1.2.3").
    Labels(map[string]string{    // Or add multiple at once
        "team":    "platform",
        "cluster": "main",
    }).
    MustStart()
```

Auto-added labels: `go_version`, `go_os`, `go_arch`.

### Presets

Use predefined profile configurations:

```go
agent.Configure("my-service").
    PushTo(url, token).
    Preset(agent.PresetProduction).  // Balanced settings
    MustStart()
```

Available presets:

| Preset | Profiles | Intervals |
|--------|----------|-----------|
| `PresetLowOverhead` | CPU, Heap | 60s |
| `PresetProduction` | CPU, Heap, Goroutine | 30s |
| `PresetDebug` | All types | 10s |

### Individual Profile Configuration

Simple (interval only):

```go
agent.Configure("my-service").
    PushTo(url, token).
    CPU(60 * time.Second).
    Heap(30 * time.Second).
    Goroutine(30 * time.Second).
    Block(60 * time.Second).
    MustStart()
```

Detailed settings:

```go
agent.Configure("my-service").
    PushTo(url, token).
    CPUProfile(agent.CPUSettings{
        Interval: 60 * time.Second,
        Duration: 10 * time.Second,
        Hz:       100,
    }).
    HeapProfile(agent.HeapSettings{
        Interval:    30 * time.Second,
        SampleBytes: 524288,
        ForceGC:     true,
    }).
    GoroutineProfile(agent.GoroutineSettings{
        Interval: 30 * time.Second,
        Debug:    1,  // 0=binary, 1=text, 2=text+labels
    }).
    BlockProfile(agent.BlockSettings{
        Interval:    60 * time.Second,
        ThresholdNs: 1,
    }).
    MutexProfile(agent.MutexSettings{
        Interval: 60 * time.Second,
        Fraction: 1,
    }).
    AllocsProfile(agent.AllocsSettings{
        Interval:    30 * time.Second,
        SampleBytes: 524288,
    }).
    TraceProfile(agent.TraceSettings{
        Interval: 120 * time.Second,
        Duration: 5 * time.Second,
    }).
    MustStart()
```

### Error Handling

```go
agent.Configure("my-service").
    PushTo(url, token).
    OnError(func(err error) {
        log.Printf("[profer] error: %v", err)
        // Send to your error tracking system
    }).
    MustStart()
```

### Connection Options

```go
agent.Configure("my-service").
    PushTo(url, token).
    WithRetries(5, 2*time.Second).      // Retry failed sends
    WithHeartbeat(15 * time.Second).    // Custom heartbeat interval
    WithoutHeartbeat().                 // Disable heartbeats
    WithoutStream().                    // Use unary RPCs instead of streaming
    MustStart()
```

### Disable Agent

Useful for local development:

```go
builder := agent.Configure("my-service").PushTo(url, token)

if os.Getenv("PROFER_DISABLED") == "true" {
    builder = builder.Disabled()
}

profiler := builder.MustStart()
```

## Config API

For more control, use the Config struct directly:

```go
cfg := &agent.Config{
    Base: agent.BaseConfig{
        ServiceName: "my-service",
        Labels: map[string]string{
            "env": "production",
        },
        Profiles: map[agent.ProfileType]agent.ProfileSettings{
            agent.ProfileTypeCPU: {
                Interval: 60 * time.Second,
                Duration: 10 * time.Second,
                Rate:     100,
            },
            agent.ProfileTypeHeap: {
                Interval:          30 * time.Second,
                Rate:              524288,
                ForceGCBeforeHeap: true,
            },
        },
        OnError: func(err error) {
            log.Printf("error: %v", err)
        },
        Enabled: true,
    },
    Push: &agent.PushConfig{
        ServerURL: "localhost:9090",
        Token:     "api-token",
        Heartbeat: agent.HeartbeatConfig{
            Enabled:  true,
            Interval: 30 * time.Second,
        },
    },
}

profiler, err := agent.New(cfg)
if err != nil {
    log.Fatal(err)
}
profiler.Start()
defer profiler.Stop()
```

## Dynamic Configuration

Profile settings can be changed from the Profer UI without redeploying your application. The agent receives configuration updates via a streaming connection and applies them automatically.

Local configuration (set via builder) takes precedence unless the server sends a "UI override" configuration.

## Graceful Shutdown

The agent handles graceful shutdown automatically:

```go
profiler := agent.Configure("my-service").
    PushTo(url, token).
    MustStart()

// Handle signals
quit := make(chan os.Signal, 1)
signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
<-quit

// Stop gracefully - completes in-flight profile uploads
profiler.Stop()
```

## Global Agent

For simple applications, use the global agent:

```go
// Start once at application startup
err := agent.StartGlobal(&agent.Config{
    Base: agent.BaseConfig{
        ServiceName: "my-service",
        Profiles:    agent.DefaultProfiles(),
    },
    Push: &agent.PushConfig{
        ServerURL: "localhost:9090",
        Token:     "token",
    },
})
if err != nil {
    log.Fatal(err)
}

// Stop at shutdown
defer agent.StopGlobal()
```

## Constants and Defaults

```go
// Default intervals
DefaultProfileInterval      = 60 * time.Second
DefaultCPUProfileDuration   = 10 * time.Second
DefaultTraceProfileDuration = 5 * time.Second

// Default rates
DefaultCPUProfileRate       = 100      // Hz
DefaultBlockProfileRate     = 1        // nanoseconds
DefaultMutexProfileFraction = 1        // 1/N events
DefaultMemProfileRate       = 524288   // bytes (512KB)

// Connection
DefaultPullPort          = 6060
DefaultHeartbeatInterval = 30 * time.Second
DefaultMaxRetries        = 3
DefaultRetryDelay        = 1 * time.Second
```

## Best Practices

1. **Use appropriate intervals**: 60s for CPU, 30s for heap is a good starting point
2. **Set labels**: Add `env`, `version`, `region` for easier filtering
3. **Handle errors**: Log or track profile collection failures
4. **Graceful shutdown**: Call `Stop()` to complete in-flight uploads
5. **Start with presets**: Use `PresetProduction` initially, tune later from UI

## Troubleshooting

### Agent not sending profiles

1. Check server connectivity: `curl -v server:9090`
2. Verify token is correct
3. Check for errors in OnError handler
4. Ensure agent is not disabled

### High CPU overhead

1. Increase profile intervals
2. Reduce CPU profile duration
3. Lower CPU profile rate (Hz)
4. Use `PresetLowOverhead`

### Missing profiles

1. Check server logs for ingestion errors
2. Verify profile types are enabled on server
3. Check disk space for profile storage
