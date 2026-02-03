# Profer

Continuous profiling platform for Go applications. Collect, store, and visualize CPU, memory, goroutine, and other pprof
profiles from your services.

## Overview

Profer consists of three main components:

- **Agent** — lightweight Go library that collects profiles and sends them to the server
- **Server** — receives profiles, stores them, and serves the web UI
- **Frontend** — React-based dashboard for viewing and analyzing profiles

<!-- Screenshot: Dashboard overview -->
![Dashboard Overview](assets/dashboard.png)

## Features

- **Multiple profile types**: CPU, Heap, Goroutine, Allocs, Block, Mutex, ThreadCreate, Trace
- **Two collection modes**: Push (agent sends to server) and Pull (server fetches from agent)
- **Dynamic configuration**: Change profiling settings from the UI without redeploying
- **Real-time status**: Track target online/offline status via heartbeats
- **Profile comparison**: Compare profiles side-by-side to identify regressions
- **Labels**: Tag profiles with custom metadata for filtering

<!-- Screenshot: Profile list view -->
![Profile List](assets/profiles.png)

<!-- Screenshot: Flamegraph view -->
![Flamegraph](assets/flamegraph.png)

## Quick Start

### 1. Start the Server

```bash
# Using Docker Compose
docker-compose up -d

# Or build from source
cd server && go build -o profer-server ./cli/server
./profer-server
```

Server will be available at `http://localhost:8080`.

### 2. Instrument Your Application

```go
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

### 3. View Profiles

Open the web UI at `http://localhost:8080` to see collected profiles.

<!-- Screenshot: Target configuration -->
![Target Config](assets/target-config.png)

## Local Development (without server)

For quick local profiling without running the server:

```go
// Add to your application
profiler := agent.PullLocal(6060).MustStart()
defer profiler.Stop()
```

Then use standard pprof tools:

```bash
go tool pprof http://localhost:6060/debug/pprof/heap
go tool pprof http://localhost:6060/debug/pprof/profile?seconds=30
```

Or install the `profer` CLI:

```bash
go install github.com/sorohimm/profer/cli/profer@latest

profer cpu localhost:6060       # Collect CPU profile
profer heap localhost:6060      # Collect heap profile
profer goroutine localhost:6060 # View goroutine stacks
```

## Agent Documentation

For detailed agent configuration options, see the [Agent README](agent/README.md).

## Architecture

```
┌─────────────────┐     gRPC      ┌─────────────────┐     HTTP      ┌─────────────────┐
│   Your App      │──────────────▶│     Server      │◀─────────────▶│    Frontend     │
│   + Agent       │               │                 │               │                 │
└─────────────────┘               └────────┬────────┘               └─────────────────┘
                                           │
                                           ▼
                                  ┌─────────────────┐
                                  │   PostgreSQL    │
                                  │   or SQLite     │
                                  └─────────────────┘
```

## Configuration

### Environment Variables

| Variable       | Description                  | Default                   |
|----------------|------------------------------|---------------------------|
| `DATABASE_URL` | PostgreSQL connection string | `sqlite://data/profer.db` |
| `GRPC_PORT`    | gRPC server port for agents  | `9090`                    |
| `HTTP_PORT`    | HTTP server port for UI      | `8080`                    |
| `STORAGE_PATH` | Path for profile storage     | `data/profiles`           |

See [.env.example](.env.example) for all available options.

## Examples

The `examples/` directory contains sample applications demonstrating different scenarios:

- `cpu-burner` — CPU-intensive workload for CPU profiling
- `memory-leaker` — Memory allocation patterns for heap profiling
- `deadlock-simulator` — Mutex contention for block/mutex profiling
- `push-example` — Push mode agent configuration
- `pull-example` — Pull mode agent configuration

```bash
cd examples
go run ./cpu-burner
```

## Development

### Prerequisites

- Go 1.21+
- Node.js 18+
- Docker (optional)

### Building

```bash
# Build everything
make build

# Build server only
make build-server

# Build frontend only
make build-frontend

# Run tests
make test
```

### Project Structure

```
profer/
├── agent/          # Go profiling agent library
├── api/            # gRPC proto definitions
├── server/         # Backend server
│   ├── cmd/        # Entry points
│   └── internal/   # Application code
├── frontend/       # React web UI
├── examples/       # Example applications
└── docs/           # Documentation
```

## License

MIT
