package server

import "embed"

//go:embed all:frontend/dist
var StaticFS embed.FS
