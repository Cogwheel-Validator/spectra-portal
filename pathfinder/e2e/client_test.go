//go:build e2e

// Package e2e exercises a running pathfinder RPC server over the network.
// It is excluded from the normal build and test run by the "e2e" build tag
// and requires E2E_PATHFINDER_URL to point at a real server; run it with:
//
//	go test -tags=e2e ./pathfinder/e2e/... -v
//
// Tests that make the pathfinder quote a swap reach the broker's SQS endpoint.
// They send requests back to back by default; set E2E_REQUEST_DELAY (a Go
// duration, e.g. 2s) to pause before each one when the server quotes against
// the public, rate limited SQS.
//
// TestAllTrades requests every token pair the server knows about, which takes
// minutes and over a thousand broker quotes. Add -short to skip it and
// -timeout 0 to let it finish.
package e2e

import (
	"connectrpc.com/connect/v2"
	"connectrpc.com/connect/v2/connecthttp"
	"net/http"
	"os"
	"testing"
	"time"

	v2betaconnect "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta/v2betaconnect"
)

// BaseURL returns the pathfinder RPC base URL under test, e.g.
// https://pathfinder.example.com, from E2E_PATHFINDER_URL.
func BaseURL() string {
	return os.Getenv("E2E_PATHFINDER_URL")
}

// RequireBaseURL skips the current test when E2E_PATHFINDER_URL isn't set,
// so these tests never run as a side effect of the normal unit-test suite.
func RequireBaseURL(t *testing.T) string {
	t.Helper()
	url := BaseURL()
	if url == "" {
		t.Skip("E2E_PATHFINDER_URL not set; skipping e2e test")
	}
	return url
}

// NewFindPathClient builds a v2beta FindPathService client against the
// configured base URL, skipping the test if none is configured.
func NewFindPathClient(t *testing.T) v2betaconnect.FindPathServiceClient {
	t.Helper()
	httpClient := &http.Client{Timeout: 30 * time.Second}
	return v2betaconnect.NewFindPathServiceClient(connect.NewClient(connecthttp.NewTransport(httpClient, RequireBaseURL(t))))
}

// NewQueryClient builds a v2beta PathfinderQueryService client against the
// configured base URL, skipping the test if none is configured.
func NewQueryClient(t *testing.T) v2betaconnect.PathfinderQueryServiceClient {
	t.Helper()
	httpClient := &http.Client{Timeout: 30 * time.Second}
	return v2betaconnect.NewPathfinderQueryServiceClient(connect.NewClient(connecthttp.NewTransport(httpClient, RequireBaseURL(t))))
}
