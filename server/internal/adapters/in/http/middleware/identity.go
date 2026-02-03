package middleware

import (
	"context"
	"net/http"

	"github.com/sorohimm/profer/server/internal/domain/entity"
)

const (
	ContextKeyIdentity ContextKey = "identity"
)

type IdentityMiddleware struct{}

func NewIdentityMiddleware() *IdentityMiddleware {
	return &IdentityMiddleware{}
}

func (m *IdentityMiddleware) Inject(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		identity := entity.DefaultIdentity()
		ctx := context.WithValue(r.Context(), ContextKeyIdentity, identity)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func GetIdentityFromContext(ctx context.Context) *entity.Identity {
	if identity, ok := ctx.Value(ContextKeyIdentity).(*entity.Identity); ok {
		return identity
	}
	return entity.DefaultIdentity()
}
