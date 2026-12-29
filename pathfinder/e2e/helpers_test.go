//go:build e2e

package e2e

import (
	"context"
	"os"
	"testing"
	"time"

	v2beta "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta/v2betaconnect"
)

// mustFindPath calls FindPath, waiting and retrying while the pathfinder's
// rate limiter rejects the request, and stops the test on any other error so
// callers never touch a nil response.
func mustFindPath(t *testing.T, client v2betaconnect.FindPathServiceClient, req *v2beta.FindPathRequest) *v2beta.FindPathResponse {
	t.Helper()
	resp, err := retryRateLimited(t, context.Background(), func(ctx context.Context) (*v2beta.FindPathResponse, error) {
		return client.FindPath(ctx, req)
	})
	if err != nil {
		t.Fatalf("FindPath %s/%s -> %s/%s: %v", req.GetChainFrom(), req.GetTokenFromDenom(), req.GetChainTo(), req.GetTokenToDenom(), err)
	}
	return resp
}

// addressesFor resolves TestAddresses for every chain ID, skipping the
// calling test when one isn't configured yet.
func addressesFor(t *testing.T, chainIDs []string) []*v2beta.ChainAddress {
	t.Helper()
	out := make([]*v2beta.ChainAddress, 0, len(chainIDs))
	for _, id := range chainIDs {
		addr, ok := TestAddresses[id]
		if !ok || addr == "" {
			t.Skipf("no test address configured for chain %q; fill in TestAddresses in fixtures.go", id)
		}
		out = append(out, &v2beta.ChainAddress{ChainId: id, Address: addr})
	}
	return out
}

// requestDelayEnv names the optional pause before each request that makes the
// pathfinder quote a swap, as a Go duration (e.g. "2s", "500ms"). Unset or
// empty means no pause. Swaps are quoted against the broker's SQS endpoint,
// which is rate limited when it is the public one, so set this when the server
// under test uses public SQS:
//
//	E2E_REQUEST_DELAY=2s go test -tags=e2e ./pathfinder/e2e/... -timeout 0 -v
const requestDelayEnv = "E2E_REQUEST_DELAY"

// requestDelay returns the configured pause between requests (zero if unset).
func requestDelay(t *testing.T) time.Duration {
	t.Helper()
	raw := os.Getenv(requestDelayEnv)
	if raw == "" {
		return 0
	}
	delay, err := time.ParseDuration(raw)
	if err != nil || delay < 0 {
		t.Fatalf("%s=%q is not a valid non-negative duration (examples: 2s, 500ms)", requestDelayEnv, raw)
	}
	return delay
}

// pace waits for the configured request delay, if any. Call it before a
// request that reaches the broker.
func pace(t *testing.T) {
	t.Helper()
	if delay := requestDelay(t); delay > 0 {
		time.Sleep(delay)
	}
}
