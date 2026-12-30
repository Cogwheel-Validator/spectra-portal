package rpc

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"testing"

	"connectrpc.com/connect/v2"
	"github.com/zeebo/assert"
)

// callWithPanic runs a handler that panics with p behind the recover
// interceptor, returning whatever still panicked out and the handler's error.
func callWithPanic(p any) (repanicked any, err error) {
	handler := recoverInterceptor()(func(context.Context, connect.Spec, connect.ServerStream) error {
		panic(p)
	})
	defer func() { repanicked = recover() }()
	err = handler(context.Background(), connect.Spec{Procedure: "/test"}, nil)
	return nil, err
}

func TestRecoverInterceptor_RepanicsAbortHandler(t *testing.T) {
	repanicked, _ := callWithPanic(http.ErrAbortHandler)
	assert.Equal(t, repanicked, any(http.ErrAbortHandler))

	wrapped := fmt.Errorf("client gone: %w", http.ErrAbortHandler)
	repanicked, _ = callWithPanic(wrapped)
	assert.Equal(t, repanicked, any(wrapped))
}

func TestRecoverInterceptor_ConvertsOtherPanics(t *testing.T) {
	for _, p := range []any{"boom", errors.New("boom")} {
		repanicked, err := callWithPanic(p)
		assert.Nil(t, repanicked)
		assert.Equal(t, connect.CodeOf(err), connect.CodeInternal)
	}
}
