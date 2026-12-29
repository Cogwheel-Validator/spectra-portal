//go:build e2e

package e2e

import (
	"fmt"
	"slices"
	"testing"

	v2beta "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta"
	"github.com/zeebo/assert"
)

// TestBasicRoutes tests that the pathfinder can find a route for every basic IBC transfers.
func TestBasicRoutes(t *testing.T) {
	client := NewFindPathClient(t)

	for _, tc := range PathfinderBasicCases {
		name := fmt.Sprintf("%s->%s %s", tc.FromChainId, tc.ToChainId, tc.FromDenom)
		t.Run(name, func(t *testing.T) {
			discover := mustFindPath(t, client, &v2beta.FindPathRequest{
				ChainFrom:      tc.FromChainId,
				TokenFromDenom: tc.FromDenom,
				AmountIn:       "10000000", // hard code this since it doesn't make sense to have different values
				ChainTo:        tc.ToChainId,
				TokenToDenom:   "", // make it auto-fill this and assert the response holds the expected one.
				SmartRoute:     true,
			})
			transfer := discover.GetDirect()
			if transfer == nil {
				t.Fatalf("expected a direct route but got indirect=%v brokerSwap=%v (error: %s)",
					discover.GetIndirect(), discover.GetBrokerSwap(), discover.GetErrorMessage())
			}
			requiredChains := discover.GetRequiredChains()
			expectedChains := []string{tc.FromChainId, tc.ToChainId}

			assert.True(t, discover.GetSuccess())
			assert.Equal(t, discover.GetResponseCode(), v2beta.ResponseCode_RESPONSE_CODE_MOCK_ADDRESSES)
			assert.Equal(t, tc.FromChainId, transfer.Transfer.FromChain)
			assert.Equal(t, tc.ToChainId, transfer.Transfer.ToChain)
			assert.Equal(t, 2, len(requiredChains))
			for _, chain := range requiredChains {
				if !slices.Contains(expectedChains, chain) {
					t.Errorf("chain %s not in the expected chains", chain)
				}
			}
			addresses := addressesFor(t, discover.GetRequiredChains())

			real := mustFindPath(t, client, &v2beta.FindPathRequest{
				ChainFrom:      tc.FromChainId,
				TokenFromDenom: tc.FromDenom,
				AmountIn:       "10000000",
				ChainTo:        tc.ToChainId,
				TokenToDenom:   "",
				Addresses:      addresses,
				SmartRoute:     true,
			})
			realTransfer := real.GetDirect()
			if realTransfer == nil {
				t.Fatalf("expected a direct route with real addresses (error: %s)", real.GetErrorMessage())
			}
			assert.True(t, real.GetSuccess())
			assert.Equal(t, real.GetResponseCode(), v2beta.ResponseCode_RESPONSE_CODE_OK)
			assert.Equal(t, tc.FromChainId, realTransfer.Transfer.FromChain)
			assert.Equal(t, tc.ToChainId, realTransfer.Transfer.ToChain)
		})
	}
}
