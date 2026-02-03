package agent

import (
	pb "github.com/sorohimm/profer/api/ingestpb"
)

func fillProtoMetadata(dst *pb.ProfileMetadata, src *ProfileMetadata) {
	if dst == nil || src == nil {
		return
	}

	dst.GoVersion = src.GoVersion
	dst.RuntimeOs = src.RuntimeOS
	dst.RuntimeArch = src.RuntimeArch
	dst.NumGoroutine = int32(src.NumGoroutine)
	dst.NumCpu = int32(src.NumCPU)

	if src.MemStats != nil {
		if dst.MemStats == nil {
			dst.MemStats = &pb.MemoryStats{}
		}
		fillProtoMemStats(dst.MemStats, src.MemStats)
	}
}

func fillProtoMemStats(dst *pb.MemoryStats, src *MemoryStats) {
	dst.Alloc = src.Alloc
	dst.TotalAlloc = src.TotalAlloc
	dst.Sys = src.Sys
	dst.NumGc = src.NumGC
	dst.HeapAlloc = src.HeapAlloc
	dst.HeapSys = src.HeapSys
	dst.HeapInuse = src.HeapInuse
}

func toProtoMetadata(src *ProfileMetadata) *pb.ProfileMetadata {
	if src == nil {
		return nil
	}

	dst := &pb.ProfileMetadata{}
	fillProtoMetadata(dst, src)
	return dst
}
