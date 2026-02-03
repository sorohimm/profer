package pprof

import (
	"os"
	"testing"
)

func BenchmarkShortFilename(b *testing.B) {
	paths := []string{
		"/home/user/go/src/github.com/example/project/pkg/handler/service.go",
		"/usr/local/go/src/runtime/proc.go",
		"short.go",
		"/a/b/c/d/e/f/g/h.go",
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		for _, p := range paths {
			_ = shortFilename(p)
		}
	}
}

func BenchmarkExtractPackageName(b *testing.B) {
	funcNames := []string{
		"github.com/example/project/pkg/handler.(*Server).ServeHTTP",
		"net/http.(*Server).Serve",
		"runtime.goexit",
		"main.main",
		"encoding/json.(*Decoder).Decode",
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		for _, fn := range funcNames {
			_ = extractPackageName(fn)
		}
	}
}

func BenchmarkGetPackageColor(b *testing.B) {
	pkgs := []string{
		"runtime",
		"net/http",
		"github.com/example/project",
		"google.golang.org/grpc",
		"encoding/json",
		"myapp/internal/service",
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		for _, pkg := range pkgs {
			_ = GetPackageColor(pkg)
		}
	}
}

func BenchmarkBuildEnrichedFlameGraph(b *testing.B) {
	data, err := os.ReadFile("testdata/sample.pb.gz")
	if err != nil {
		b.Skip("testdata/sample.pb.gz not found, skipping benchmark")
	}

	parser := NewParser()

	b.ResetTimer()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		_, err := parser.BuildEnriched(data)
		if err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkAggregateBySelfAndCum(b *testing.B) {
	data, err := os.ReadFile("testdata/sample.pb.gz")
	if err != nil {
		b.Skip("testdata/sample.pb.gz not found, skipping benchmark")
	}

	parser := NewParser()
	prof, err := parser.parseProfile(data)
	if err != nil {
		b.Fatal(err)
	}

	b.ResetTimer()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		_ = parser.aggregateBySelfAndCum(prof)
	}
}

func BenchmarkCompare(b *testing.B) {
	baseData, err := os.ReadFile("testdata/sample.pb.gz")
	if err != nil {
		b.Skip("testdata/sample.pb.gz not found, skipping benchmark")
	}
	targetData := baseData

	parser := NewParser()

	b.ResetTimer()
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		_, err := parser.Compare(baseData, targetData, "")
		if err != nil {
			b.Fatal(err)
		}
	}
}
