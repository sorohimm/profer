package main

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"sort"
	"strings"
	"syscall"
	"time"

	"github.com/google/pprof/profile"
)

//go:embed viewer
var viewerFS embed.FS

const usage = `profer - profile collector and viewer

Usage:
  profer <addr>                      Open pprof index in browser
  profer cpu <addr> [flags]          Collect and view CPU profile
  profer heap <addr> [flags]         Collect and view heap profile
  profer goroutine <addr> [flags]    Collect and view goroutine profile
  profer allocs <addr> [flags]       Collect and view allocs profile
  profer block <addr> [flags]        Collect and view block profile
  profer mutex <addr> [flags]        Collect and view mutex profile
  profer threadcreate <addr> [flags] Collect and view threadcreate profile
  profer trace <addr> [flags]        Collect execution trace (opens go tool trace)

Flags:
  --seconds=N    Duration for CPU/trace profiles (default: 30 for cpu, 5 for trace)
  --port=N       Local viewer port (default: random)
  --output, -o   Save profile to file
  --no-browser   Don't open browser, just save file

Examples:
  profer localhost:6060              # Open pprof index
  profer cpu localhost:6060          # Collect 30s CPU profile and view flamegraph
  profer heap localhost:6060         # Collect heap profile and view flamegraph
  profer cpu localhost:6060 -o cpu.pb.gz --no-browser
`

func main() {
	if len(os.Args) < 2 {
		fmt.Print(usage)
		os.Exit(1)
	}

	cmd := os.Args[1]

	if strings.Contains(cmd, ":") || strings.Contains(cmd, "localhost") {
		openBrowser(normalizeAddr(cmd) + "/debug/pprof/")
		return
	}

	if cmd == "help" || cmd == "--help" || cmd == "-h" {
		fmt.Print(usage)
		return
	}

	if len(os.Args) < 3 {
		fmt.Fprintf(os.Stderr, "Error: address required\n\n")
		fmt.Print(usage)
		os.Exit(1)
	}

	addr := normalizeAddr(os.Args[2])

	fs := flag.NewFlagSet(cmd, flag.ExitOnError)
	seconds := fs.Int("seconds", 0, "duration in seconds")
	port := fs.Int("port", 0, "local viewer port")
	output := fs.String("output", "", "output file")
	outputShort := fs.String("o", "", "output file (short)")
	noBrowser := fs.Bool("no-browser", false, "don't open browser")

	if err := fs.Parse(os.Args[3:]); err != nil {
		os.Exit(1)
	}

	if *outputShort != "" && *output == "" {
		*output = *outputShort
	}

	switch cmd {
	case "cpu", "profile":
		sec := *seconds
		if sec == 0 {
			sec = 30
		}
		collectAndView(addr, "profile", "cpu", sec, *port, *output, *noBrowser)

	case "heap":
		collectAndView(addr, "heap", "heap", 0, *port, *output, *noBrowser)

	case "goroutine":
		collectAndView(addr, "goroutine", "goroutine", 0, *port, *output, *noBrowser)

	case "allocs":
		collectAndView(addr, "allocs", "allocs", 0, *port, *output, *noBrowser)

	case "block":
		collectAndView(addr, "block", "block", 0, *port, *output, *noBrowser)

	case "mutex":
		collectAndView(addr, "mutex", "mutex", 0, *port, *output, *noBrowser)

	case "threadcreate":
		collectAndView(addr, "threadcreate", "threadcreate", 0, *port, *output, *noBrowser)

	case "trace":
		sec := *seconds
		if sec == 0 {
			sec = 5
		}
		collectTrace(addr, sec, *output, *noBrowser)

	default:
		fmt.Fprintf(os.Stderr, "Unknown command: %s\n\n", cmd)
		fmt.Print(usage)
		os.Exit(1)
	}
}

func normalizeAddr(addr string) string {
	if !strings.HasPrefix(addr, "http://") && !strings.HasPrefix(addr, "https://") {
		addr = "http://" + addr
	}
	return strings.TrimSuffix(addr, "/")
}

func collectAndView(addr, endpoint, profileType string, seconds, port int, output string, noBrowser bool) {
	url := fmt.Sprintf("%s/debug/pprof/%s", addr, endpoint)
	if seconds > 0 {
		url += fmt.Sprintf("?seconds=%d", seconds)
	}

	fmt.Printf("Collecting %s profile", profileType)
	if seconds > 0 {
		fmt.Printf(" (%ds)", seconds)
	}
	fmt.Println("...")

	client := &http.Client{
		Timeout: time.Duration(seconds+120) * time.Second,
	}

	resp, err := client.Get(url)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		fmt.Fprintf(os.Stderr, "Error: %s\n%s\n", resp.Status, string(body))
		os.Exit(1)
	}

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error reading response: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("Collected %d bytes\n", len(data))

	if output != "" {
		if err := os.WriteFile(output, data, 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Error saving file: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("Saved to %s\n", output)
	}

	if noBrowser {
		if output == "" {
			tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("%s-%s.pb.gz", profileType, time.Now().Format("20060102-150405")))
			if err := os.WriteFile(tmpFile, data, 0644); err != nil {
				fmt.Fprintf(os.Stderr, "Error saving file: %v\n", err)
				os.Exit(1)
			}
			fmt.Printf("Saved to %s\n", tmpFile)
		}
		return
	}

	prof, err := parseProfile(data)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error parsing profile: %v\n", err)
		os.Exit(1)
	}

	flameResponse := profileToFlameGraphResponse(prof, profileType)

	startViewer(flameResponse, port)
}

func collectTrace(addr string, seconds int, output string, noBrowser bool) {
	url := fmt.Sprintf("%s/debug/pprof/trace?seconds=%d", addr, seconds)

	fmt.Printf("Collecting trace (%ds)...\n", seconds)

	client := &http.Client{
		Timeout: time.Duration(seconds+60) * time.Second,
	}

	resp, err := client.Get(url)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		fmt.Fprintf(os.Stderr, "Error: %s\n%s\n", resp.Status, string(body))
		os.Exit(1)
	}

	data, err := io.ReadAll(resp.Body)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error reading response: %v\n", err)
		os.Exit(1)
	}

	outFile := output
	if outFile == "" {
		outFile = filepath.Join(os.TempDir(), fmt.Sprintf("trace-%s.out", time.Now().Format("20060102-150405")))
	}

	if err := os.WriteFile(outFile, data, 0644); err != nil {
		fmt.Fprintf(os.Stderr, "Error saving file: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("Saved trace to %s (%d bytes)\n", outFile, len(data))

	if noBrowser {
		return
	}

	fmt.Println("Opening with go tool trace...")
	cmd := exec.Command("go", "tool", "trace", outFile)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		fmt.Printf("Run manually: go tool trace %s\n", outFile)
	}
}

func parseProfile(data []byte) (*profile.Profile, error) {
	reader := bytes.NewReader(data)

	gzReader, err := gzip.NewReader(reader)
	if err != nil {
		reader.Reset(data)
		return profile.Parse(reader)
	}
	defer gzReader.Close()

	return profile.Parse(gzReader)
}

// FlameGraphResponse matches the frontend's expected format
type FlameGraphResponse struct {
	Profile      FlameGraphProfileInfo `json:"profile"`
	Stats        FlameGraphStats       `json:"stats"`
	TopFunctions []TopFunctionEntry    `json:"topFunctions"`
	Root         *FlameNode            `json:"root"`
}

type FlameGraphProfileInfo struct {
	Type       string `json:"type"`
	SampleType string `json:"sampleType"`
	Unit       string `json:"unit"`
	TotalValue int64  `json:"totalValue"`
	CapturedAt string `json:"capturedAt"`
	Duration   string `json:"duration,omitempty"`
}

type FlameGraphStats struct {
	TotalValue      int64 `json:"totalValue"`
	UniqueFunctions int   `json:"uniqueFunctions"`
	MaxDepth        int   `json:"maxDepth"`
	SamplesCount    int   `json:"samplesCount"`
}

type TopFunctionEntry struct {
	Name         string  `json:"name"`
	Package      string  `json:"package"`
	Self         int64   `json:"self"`
	SelfPercent  float64 `json:"selfPercent"`
	Total        int64   `json:"total"`
	TotalPercent float64 `json:"totalPercent"`
}

type FlameNode struct {
	ID           string       `json:"id"`
	Name         string       `json:"name"`
	FullName     string       `json:"fullName"`
	Package      string       `json:"package"`
	File         string       `json:"file,omitempty"`
	Line         int64        `json:"line,omitempty"`
	Value        int64        `json:"value"`
	Self         int64        `json:"self"`
	SelfPercent  float64      `json:"selfPercent"`
	ValuePercent float64      `json:"valuePercent"`
	Depth        int          `json:"depth"`
	Color        string       `json:"color"`
	Children     []*FlameNode `json:"children,omitempty"`
}

func profileToFlameGraphResponse(prof *profile.Profile, profileType string) *FlameGraphResponse {
	valueIdx := 0
	sampleType := "samples"
	unit := "count"

	if len(prof.SampleType) > 0 {
		st := prof.SampleType[0]
		sampleType = st.Type
		unit = st.Unit

		// Find best sample type for this profile
		for i, st := range prof.SampleType {
			switch profileType {
			case "heap":
				if st.Type == "inuse_space" {
					valueIdx = i
					sampleType = st.Type
					unit = st.Unit
				}
			case "allocs":
				if st.Type == "alloc_space" {
					valueIdx = i
					sampleType = st.Type
					unit = st.Unit
				}
			case "cpu":
				if st.Type == "cpu" || st.Type == "samples" {
					valueIdx = i
					sampleType = st.Type
					unit = st.Unit
				}
			}
		}
	}

	// Build flame tree
	root := &FlameNode{
		ID:       "root",
		Name:     "root",
		FullName: "root",
		Package:  "",
		Children: make([]*FlameNode, 0),
	}

	functionSelf := make(map[string]int64)
	functionTotal := make(map[string]int64)
	uniqueFunctions := make(map[string]bool)
	maxDepth := 0

	for _, sample := range prof.Sample {
		if len(sample.Location) == 0 {
			continue
		}

		value := sample.Value[valueIdx]
		if value <= 0 {
			continue
		}

		current := root
		root.Value += value
		depth := 0

		// Walk from bottom (root of call) to top (leaf)
		for i := len(sample.Location) - 1; i >= 0; i-- {
			loc := sample.Location[i]
			for j := len(loc.Line) - 1; j >= 0; j-- {
				line := loc.Line[j]
				depth++

				name := "unknown"
				fullName := "unknown"
				pkg := ""
				file := ""
				lineNo := int64(0)

				if line.Function != nil {
					name = line.Function.Name
					fullName = line.Function.Name
					pkg = extractPackage(line.Function.Name)
					file = line.Function.Filename
					lineNo = line.Line
				}

				uniqueFunctions[name] = true

				// Track self time (only for leaf)
				if i == 0 && j == 0 {
					functionSelf[name] += value
				}
				functionTotal[name] += value

				var child *FlameNode
				for _, c := range current.Children {
					if c.Name == name && c.File == file && c.Line == lineNo {
						child = c
						break
					}
				}

				if child == nil {
					child = &FlameNode{
						ID:       generateID(name, file, lineNo, depth),
						Name:     name,
						FullName: fullName,
						Package:  pkg,
						File:     file,
						Line:     lineNo,
						Depth:    depth,
						Children: make([]*FlameNode, 0),
					}
					current.Children = append(current.Children, child)
				}

				child.Value += value
				if i == 0 && j == 0 {
					child.Self += value
				}

				current = child

				if depth > maxDepth {
					maxDepth = depth
				}
			}
		}
	}

	totalValue := root.Value
	if totalValue == 0 {
		totalValue = 1
	}

	// Calculate percentages and colors
	calculatePercents(root, totalValue)

	// Build top functions list
	topFunctions := make([]TopFunctionEntry, 0, len(functionSelf))
	for name := range uniqueFunctions {
		self := functionSelf[name]
		total := functionTotal[name]
		topFunctions = append(topFunctions, TopFunctionEntry{
			Name:         name,
			Package:      extractPackage(name),
			Self:         self,
			SelfPercent:  float64(self) / float64(totalValue) * 100,
			Total:        total,
			TotalPercent: float64(total) / float64(totalValue) * 100,
		})
	}

	// Sort by self descending
	sort.Slice(topFunctions, func(i, j int) bool {
		return topFunctions[i].Self > topFunctions[j].Self
	})

	// Limit to top 100
	if len(topFunctions) > 100 {
		topFunctions = topFunctions[:100]
	}

	return &FlameGraphResponse{
		Profile: FlameGraphProfileInfo{
			Type:       profileType,
			SampleType: sampleType,
			Unit:       unit,
			TotalValue: totalValue,
			CapturedAt: time.Now().Format(time.RFC3339),
		},
		Stats: FlameGraphStats{
			TotalValue:      totalValue,
			UniqueFunctions: len(uniqueFunctions),
			MaxDepth:        maxDepth,
			SamplesCount:    len(prof.Sample),
		},
		TopFunctions: topFunctions,
		Root:         root,
	}
}

func calculatePercents(node *FlameNode, totalValue int64) {
	node.ValuePercent = float64(node.Value) / float64(totalValue) * 100
	node.SelfPercent = float64(node.Self) / float64(totalValue) * 100
	node.Color = getColor(node.Package, node.SelfPercent)

	// Sort children by value descending
	sort.Slice(node.Children, func(i, j int) bool {
		return node.Children[i].Value > node.Children[j].Value
	})

	for _, child := range node.Children {
		calculatePercents(child, totalValue)
	}
}

func extractPackage(name string) string {
	// Go package extraction
	lastSlash := strings.LastIndex(name, "/")
	if lastSlash >= 0 {
		name = name[lastSlash+1:]
	}
	dot := strings.Index(name, ".")
	if dot >= 0 {
		return name[:dot]
	}
	return name
}

func generateID(name, file string, line int64, depth int) string {
	h := sha256.New()
	fmt.Fprintf(h, "%s:%s:%d:%d", name, file, line, depth)
	return hex.EncodeToString(h.Sum(nil))[:16]
}

func getColor(pkg string, selfPercent float64) string {
	// Package-based colors (matching frontend)
	pkgLower := strings.ToLower(pkg)

	switch {
	case strings.HasPrefix(pkgLower, "runtime"):
		return "#6b7280"
	case strings.Contains(pkgLower, "net") || strings.Contains(pkgLower, "http"):
		return "#3b82f6"
	case strings.Contains(pkgLower, "crypto"):
		return "#8b5cf6"
	case strings.Contains(pkgLower, "sync") || strings.Contains(pkgLower, "atomic"):
		return "#f59e0b"
	case strings.Contains(pkgLower, "encoding") || strings.Contains(pkgLower, "json"):
		return "#10b981"
	case strings.Contains(pkgLower, "syscall"):
		return "#ef4444"
	default:
		// Application code - green shades based on self%
		if selfPercent > 5 {
			return "#22c55e"
		}
		return "#4ade80"
	}
}

func startViewer(response *FlameGraphResponse, port int) {
	jsonData, err := json.Marshal(response)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error encoding data: %v\n", err)
		os.Exit(1)
	}

	listener, err := net.Listen("tcp", fmt.Sprintf(":%d", port))
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error starting server: %v\n", err)
		os.Exit(1)
	}

	actualPort := listener.Addr().(*net.TCPAddr).Port

	// Get embedded viewer files
	viewerSubFS, err := fs.Sub(viewerFS, "viewer")
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error loading viewer: %v\n", err)
		os.Exit(1)
	}

	mux := http.NewServeMux()

	// Serve data.json
	mux.HandleFunc("/data.json", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write(jsonData)
	})

	// Serve viewer files
	fileServer := http.FileServer(http.FS(viewerSubFS))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Redirect root to standalone.html
		if r.URL.Path == "/" {
			r.URL.Path = "/standalone.html"
		}
		fileServer.ServeHTTP(w, r)
	})

	server := &http.Server{Handler: mux}

	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			fmt.Fprintf(os.Stderr, "Server error: %v\n", err)
		}
	}()

	url := fmt.Sprintf("http://localhost:%d", actualPort)
	fmt.Printf("Viewer running at %s\n", url)
	fmt.Println("Press Ctrl+C to stop")

	openBrowser(url)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	fmt.Println("\nShutting down...")
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	server.Shutdown(ctx)
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch {
	case fileExists("/usr/bin/open"):
		cmd = exec.Command("open", url)
	case fileExists("/usr/bin/xdg-open"):
		cmd = exec.Command("xdg-open", url)
	default:
		fmt.Printf("Open in browser: %s\n", url)
		return
	}
	cmd.Start()
}

func fileExists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}
