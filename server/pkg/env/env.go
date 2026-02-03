package env

import (
	"os"
	"path/filepath"

	"github.com/joho/godotenv"
)

var DefaultEnvFiles = []string{
	".env",
	".env.local",
}

func Load() error {
	return LoadFiles(DefaultEnvFiles...)
}

func LoadFiles(filenames ...string) error {
	paths := findEnvFiles(filenames...)
	if len(paths) == 0 {
		return nil
	}

	return godotenv.Load(paths...)
}

func findEnvFiles(filenames ...string) []string {
	var found []string

	searchDirs := getSearchDirs()

	for _, filename := range filenames {
		for _, dir := range searchDirs {
			path := filepath.Join(dir, filename)
			if fileExists(path) {
				found = append(found, path)
				break
			}
		}
	}

	return found
}

func getSearchDirs() []string {
	var dirs []string

	if cwd, err := os.Getwd(); err == nil {
		dirs = append(dirs, cwd)
	}

	if exe, err := os.Executable(); err == nil {
		dirs = append(dirs, filepath.Dir(exe))
	}

	return dirs
}

func fileExists(path string) bool {
	info, err := os.Stat(path)
	if err != nil {
		return false
	}
	return !info.IsDir()
}
