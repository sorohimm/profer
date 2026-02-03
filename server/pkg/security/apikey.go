package security

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"strings"
)

const (
	TokenPrefix = "gp_proj_"

	keyLength  = 32
	saltLength = 16
)

type GeneratedKey struct {
	PlainKey  string
	KeyHash   string
	KeyPrefix string
}

func GenerateToken() (*GeneratedKey, error) {
	keyBytes := make([]byte, keyLength)
	if _, err := rand.Read(keyBytes); err != nil {
		return nil, fmt.Errorf("failed to generate random token: %w", err)
	}

	tokBody := base64.RawURLEncoding.EncodeToString(keyBytes)
	plainKey := TokenPrefix + tokBody

	hash, err := Hash(plainKey)
	if err != nil {
		return nil, err
	}

	return &GeneratedKey{
		PlainKey:  plainKey,
		KeyHash:   hash,
		KeyPrefix: plainKey[:len(TokenPrefix)+8],
	}, nil
}

func Hash(key string) (string, error) {
	salt := make([]byte, saltLength)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("failed to generate salt: %w", err)
	}

	hash := computeSHA256([]byte(key), salt)

	b64Salt := base64.RawStdEncoding.EncodeToString(salt)
	b64Hash := base64.RawStdEncoding.EncodeToString(hash)

	return fmt.Sprintf("$sha256$%s$%s", b64Salt, b64Hash), nil
}

func computeSHA256(key, salt []byte) []byte {
	h := sha256.New()
	h.Write(salt)
	h.Write(key)
	return h.Sum(nil)
}

func VerifyToken(key, encodedHash string) bool {
	parts := strings.Split(encodedHash, "$")
	if len(parts) != 4 || parts[1] != "sha256" {
		return false
	}

	salt, err := base64.RawStdEncoding.DecodeString(parts[2])
	if err != nil {
		return false
	}

	expectedHash, err := base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil {
		return false
	}

	computedHash := computeSHA256([]byte(key), salt)
	return subtle.ConstantTimeCompare(computedHash, expectedHash) == 1
}

func ExtractPrefix(key string) string {
	if !strings.HasPrefix(key, TokenPrefix) {
		return ""
	}
	if len(key) < len(TokenPrefix)+8 {
		return ""
	}
	return key[:len(TokenPrefix)+8]
}

func IsValidFormat(key string) bool {
	if !strings.HasPrefix(key, TokenPrefix) {
		return false
	}
	return len(key) >= len(TokenPrefix)+8
}
