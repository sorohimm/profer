.PHONY: all build clean frontend backend backend-only build-all dev dev-frontend dev-backend test lint tidy deps migrate mocks proto proto-deps docker-build docker-up docker-down help copy-frontend clean-frontend

BINARY_NAME := profer
BUILD_DIR := ./build
FRONTEND_DIR := ./frontend
SERVER_DIR := ./server
AGENT_DIR := ./agent
API_DIR := ./api

LDFLAGS := -ldflags="-s -w"
CGO_ENABLED := 0

all: build

build: frontend backend
	@echo "Build complete: $(BUILD_DIR)/$(BINARY_NAME)"

frontend:
	@echo "Building frontend..."
	@cd $(FRONTEND_DIR) && npm install && npm run build
	@echo "Frontend build complete"

copy-frontend:
	@echo "Copying frontend to server..."
	@mkdir -p $(SERVER_DIR)/frontend
	@rm -rf $(SERVER_DIR)/frontend/dist
	@cp -r $(FRONTEND_DIR)/dist $(SERVER_DIR)/frontend/

clean-frontend:
	@echo "Cleaning frontend from server..."
	@rm -rf $(SERVER_DIR)/frontend

backend: copy-frontend
	@echo "Building backend..."
	@mkdir -p $(BUILD_DIR)
	@cd $(SERVER_DIR) && CGO_ENABLED=$(CGO_ENABLED) go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME) ./cmd/server
	@$(MAKE) clean-frontend
	@echo "Backend build complete"

dev:
	@echo "Starting development servers..."
	@$(MAKE) -j2 dev-frontend dev-backend

dev-frontend:
	@cd $(FRONTEND_DIR) && npm run dev

dev-backend:
	@cd $(SERVER_DIR) && go run ./cmd/server/main.go

backend-only: copy-frontend
	@echo "Building backend only..."
	@mkdir -p $(BUILD_DIR)
	@cd $(SERVER_DIR) && CGO_ENABLED=$(CGO_ENABLED) go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME) ./cmd/server
	@$(MAKE) clean-frontend

build-all: frontend copy-frontend
	@echo "Building for multiple platforms..."
	@mkdir -p $(BUILD_DIR)
	@cd $(SERVER_DIR) && GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME)-linux-amd64 ./cmd/server
	@cd $(SERVER_DIR) && GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME)-linux-arm64 ./cmd/server
	@cd $(SERVER_DIR) && GOOS=darwin GOARCH=amd64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME)-darwin-amd64 ./cmd/server
	@cd $(SERVER_DIR) && GOOS=darwin GOARCH=arm64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME)-darwin-arm64 ./cmd/server
	@cd $(SERVER_DIR) && GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build $(LDFLAGS) -o ../$(BUILD_DIR)/$(BINARY_NAME)-windows-amd64.exe ./cmd/server
	@$(MAKE) clean-frontend
	@echo "Multi-platform build complete"

test:
	@echo "Running tests..."
	@cd $(API_DIR) && go test -v -race -cover ./...
	@cd $(AGENT_DIR) && go test -v -race -cover ./...
	@cd $(SERVER_DIR) && go test -v -race -cover ./...

lint:
	@echo "Running linter..."
	@cd $(API_DIR) && golangci-lint run ./...
	@cd $(AGENT_DIR) && golangci-lint run ./...
	@cd $(SERVER_DIR) && golangci-lint run ./...

clean:
	@echo "Cleaning..."
	@rm -rf $(BUILD_DIR)
	@rm -rf $(FRONTEND_DIR)/dist
	@rm -rf $(FRONTEND_DIR)/node_modules
	@rm -rf $(SERVER_DIR)/frontend
	@cd $(API_DIR) && go clean
	@cd $(AGENT_DIR) && go clean
	@cd $(SERVER_DIR) && go clean
	@echo "Clean complete"

docker-build:
	@echo "Building Docker image..."
	@docker build -t profer:latest .

docker-up:
	@docker-compose up -d

docker-down:
	@docker-compose down

deps:
	@echo "Installing dependencies..."
	@cd $(API_DIR) && go mod download
	@cd $(AGENT_DIR) && go mod download
	@cd $(SERVER_DIR) && go mod download
	@cd $(FRONTEND_DIR) && npm install
	@echo "Dependencies installed"

tidy:
	@echo "Tidying modules..."
	@cd $(API_DIR) && go mod tidy
	@cd $(AGENT_DIR) && go mod tidy
	@cd $(SERVER_DIR) && go mod tidy

migrate:
	@echo "Running migrations..."
	@cd $(SERVER_DIR) && go run ./cmd/server/main.go migrate

mocks:
	@echo "Generating mocks..."
	@cd $(SERVER_DIR) && go generate ./...

proto: proto-deps
	@echo "Generating protobuf files..."
	@protoc --proto_path=api/proto \
		--go_out=api/ingestpb --go_opt=paths=source_relative \
		--go-grpc_out=api/ingestpb --go-grpc_opt=paths=source_relative \
		api/proto/ingest.proto
	@protoc --proto_path=api/proto \
		--go_out=api/agentpb --go_opt=paths=source_relative \
		--go-grpc_out=api/agentpb --go-grpc_opt=paths=source_relative \
		api/proto/agent.proto
	@echo "Protobuf generation complete"

proto-deps:
	@echo "Installing protobuf dependencies..."
	@go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
	@go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
