module github.com/sorohimm/profer/examples

go 1.24.0

require github.com/sorohimm/profer/agent v0.0.0

require (
	github.com/sorohimm/profer/api v0.0.0 // indirect
	golang.org/x/net v0.48.0 // indirect
	golang.org/x/sys v0.40.0 // indirect
	golang.org/x/text v0.33.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20251029180050-ab9386a59fda // indirect
	google.golang.org/grpc v1.78.0 // indirect
	google.golang.org/protobuf v1.36.11 // indirect
)

replace (
	github.com/sorohimm/profer/agent => ../agent
	github.com/sorohimm/profer/api => ../api
)
