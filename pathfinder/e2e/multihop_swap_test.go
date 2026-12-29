//go:build e2e

package e2e

import (
	"slices"
	"testing"

	v2beta "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta"
	"github.com/zeebo/assert"
)

func TestMultiHopSwap(t *testing.T) {
	client := NewFindPathClient(t)

	for _, tc := range MultiHopSwapCases {
		t.Run(tc.Name, func(t *testing.T) {
			// The e2e test runs against real SQS; E2E_REQUEST_DELAY paces it.
			pace(t)
			discover := mustFindPath(t, client, &v2beta.FindPathRequest{
				ChainFrom:      tc.ChainFrom,
				TokenFromDenom: tc.TokenFromDenom,
				AmountIn:       tc.AmountIn,
				ChainTo:        tc.ChainTo,
				TokenToDenom:   tc.TokenToDenom,
				SmartRoute:     true,
			})
			assert.True(t, discover.GetSuccess())
			requiredChains := discover.GetRequiredChains()
			expectedChains := getRequiredChainsMultiHop(discover.GetBrokerSwap())
			assert.Equal(t, expectedChains, requiredChains)

			broker := discover.GetBrokerSwap()
			if broker == nil {
				t.Fatal("expected a broker_swap route (route topology may no longer need a swap for this pair)")
			}
			assert.NotNil(t, broker.GetSwap())

			addresses := addressesFor(t, discover.GetRequiredChains())

			real := mustFindPath(t, client, &v2beta.FindPathRequest{
				ChainFrom:      tc.ChainFrom,
				TokenFromDenom: tc.TokenFromDenom,
				AmountIn:       tc.AmountIn,
				ChainTo:        tc.ChainTo,
				TokenToDenom:   tc.TokenToDenom,
				Addresses:      addresses,
				SmartRoute:     true,
			})
			assert.True(t, real.GetSuccess())
			assert.Equal(t, real.GetResponseCode(), v2beta.ResponseCode_RESPONSE_CODE_OK)

			realBroker := real.GetBrokerSwap()
			if realBroker == nil {
				t.Fatal("expected broker_swap route on the real-address call")
			}
			if len(realBroker.InboundLegs) < 1 && len(realBroker.OutboundLegs) < 1 {
				t.Fatal("expected to have a transaction that would include some kind of bridging")
			}
			assert.NotNil(t, realBroker.Execution)
		})
	}
}

func getRequiredChainsMultiHop(data *v2beta.BrokerSwapRoute) []string {
	chainSet := make(map[string]struct{})
	requiredChains := make([]string, 0, len(data.InboundLegs)+len(data.OutboundLegs)+1)
	for _, leg := range data.InboundLegs {
		// Just in case since this is safer
		chainSet[leg.FromChain] = struct{}{}
		chainSet[leg.ToChain] = struct{}{}
	}
	for _, leg := range data.OutboundLegs {
		chainSet[leg.FromChain] = struct{}{}
		chainSet[leg.ToChain] = struct{}{}
	}
	for chain := range chainSet {
		requiredChains = append(requiredChains, chain)
	}
	slices.Sort(requiredChains)
	return requiredChains
}
