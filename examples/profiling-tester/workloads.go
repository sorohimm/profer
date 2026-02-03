package main

import (
	"context"
	"math"
	"runtime"
	"sync"
	"time"
)

// --- CPU ---

func cpuHot(iterations int) {
	for i := 0; i < iterations; i++ {
		_ = math.Sqrt(float64(i))
	}
}

// --- Heap (inuse) ---

var (
	retained   [][]byte
	retainedMu sync.Mutex
)

func allocateAndRetain(size, count int) {
	retainedMu.Lock()
	defer retainedMu.Unlock()
	for i := 0; i < count; i++ {
		buf := make([]byte, size)
		retained = append(retained, buf)
	}
}

// --- Heap (alloc) ---

func allocateAndRelease(size, count int) {
	for i := 0; i < count; i++ {
		buf := make([]byte, size)
		_ = buf
	}
}

// --- Allocs ---

func manySmallAllocs(count int) {
	for i := 0; i < count; i++ {
		buf := make([]byte, 64)
		_ = buf
	}
}

// --- Goroutines ---

var (
	cancelFuncs   []context.CancelFunc
	cancelFuncsMu sync.Mutex
)

func spawnIdleGoroutines(count int) {
	ctx, cancel := context.WithCancel(context.Background())
	cancelFuncsMu.Lock()
	cancelFuncs = append(cancelFuncs, cancel)
	cancelFuncsMu.Unlock()

	for i := 0; i < count; i++ {
		go func() {
			<-ctx.Done()
		}()
	}
}

// --- Block ---

func blockOnChannel(readers int, delay time.Duration) {
	ch := make(chan int)
	var wg sync.WaitGroup

	for i := 0; i < readers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-ch
		}()
	}

	time.Sleep(delay)
	close(ch)
	wg.Wait()
}

// --- Mutex ---

func mutexContention(goroutines int, holdTime time.Duration) {
	var mu sync.Mutex
	var wg sync.WaitGroup

	for i := 0; i < goroutines; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			time.Sleep(holdTime)
			mu.Unlock()
		}()
	}
	wg.Wait()
}

// --- Threadcreate ---

func spawnOSThreads(count int) {
	var wg sync.WaitGroup
	for i := 0; i < count; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			runtime.LockOSThread()
			defer runtime.UnlockOSThread()
			time.Sleep(time.Second)
		}()
	}
	wg.Wait()
}

// --- Trace activity ---

func traceActivity(duration time.Duration) {
	var wg sync.WaitGroup
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			cpuHot(10000)
			time.Sleep(duration / 10)
			_ = make([]byte, 1024)
		}()
	}
	wg.Wait()
}

// --- Reset ---

func resetAll() {
	cancelFuncsMu.Lock()
	for _, cancel := range cancelFuncs {
		cancel()
	}
	cancelFuncs = nil
	cancelFuncsMu.Unlock()

	retainedMu.Lock()
	retained = nil
	retainedMu.Unlock()

	runtime.GC()
}
