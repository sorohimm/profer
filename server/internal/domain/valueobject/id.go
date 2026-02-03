package valueobject

import (
	"crypto/rand"
	"encoding/hex"
	"time"
)

func NewID() string {
	timestamp := time.Now().UnixNano()
	randomBytes := make([]byte, 8)
	//nolint:errcheck
	_, _ = rand.Read(randomBytes)

	id := make([]byte, 16)
	for i := 0; i < 8; i++ {
		id[i] = byte(timestamp >> (56 - i*8))
	}
	copy(id[8:], randomBytes)

	return hex.EncodeToString(id)
}
