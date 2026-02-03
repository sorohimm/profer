package agent

import (
	"bytes"
	"compress/gzip"
	"io"
	"sync"
)

var profileBufferPool = sync.Pool{
	New: func() interface{} {
		return bytes.NewBuffer(make([]byte, 0, ProfileBufferInitSize))
	},
}

func getProfileBuffer() *bytes.Buffer {
	buf := profileBufferPool.Get().(*bytes.Buffer)
	buf.Reset()
	return buf
}

func putProfileBuffer(buf *bytes.Buffer) {
	if buf.Cap() > MaxPooledBufferSize {
		return
	}
	profileBufferPool.Put(buf)
}

var compressBufferPool = sync.Pool{
	New: func() interface{} {
		return bytes.NewBuffer(make([]byte, 0, CompressBufferInitSize))
	},
}

func getCompressBuffer() *bytes.Buffer {
	buf := compressBufferPool.Get().(*bytes.Buffer)
	buf.Reset()
	return buf
}

func putCompressBuffer(buf *bytes.Buffer) {
	if buf.Cap() > MaxPooledBufferSize/2 {
		return
	}
	compressBufferPool.Put(buf)
}

var gzipWriterPool = sync.Pool{
	New: func() interface{} {
		w, _ := gzip.NewWriterLevel(nil, gzip.BestSpeed)
		return w
	},
}

func getGzipWriter(w io.Writer) *gzip.Writer {
	gw := gzipWriterPool.Get().(*gzip.Writer)
	gw.Reset(w)
	return gw
}

func putGzipWriter(gw *gzip.Writer) {
	gzipWriterPool.Put(gw)
}
