//go:build e2e

package e2e

import (
	"context"
	"testing"

	v2beta "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta"
	"github.com/zeebo/assert"
	"google.golang.org/protobuf/types/known/emptypb"
)

// TestListSupportedChains is a cheap connectivity smoke test: if this
// fails, the server isn't reachable and the heavier FindPath suites won't
// tell you anything useful either.
func TestListSupportedChains(t *testing.T) {
	client := NewQueryClient(t)

	resp, err := retryRateLimited(t, context.Background(), func(ctx context.Context) (*v2beta.ListSupportedChainsResponse, error) {
		return client.ListSupportedChains(ctx, &emptypb.Empty{})
	})
	assert.NoError(t, err)
	assert.True(t, len(resp.GetChainIds()) > 0)
}
