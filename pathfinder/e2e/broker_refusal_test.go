//go:build e2e

package e2e

import "testing"

// TestBrokerRefusedQuote pins which failures TestAllTrades may skip. It needs
// no server.
func TestBrokerRefusedQuote(t *testing.T) {
	const broker = "Broker swap route found but query failed: broker query failed: osmosis-sqs query failed after 4 attempts: "
	tests := []struct {
		name    string
		message string
		want    bool
	}{
		{"not enough liquidity", broker + `failover HTTP 422: {"message":"not enough liquidity to complete swap in pool (2074) with amount in (999000uosmo)"}`, true},
		{"no candidate routes", broker + `failover HTTP 404: {"message":"no candidate routes found"}`, true},
		{"refusal without failover", broker + `request failed after 3 retries: HTTP 404: {"message":"no candidate routes found"}`, true},
		{"unknown denom", broker + `failover HTTP 400: {"message":"denom is not a valid chain denom (ibc/0000)"}`, false},
		{"server error", broker + `failover HTTP 500: {"message":"internal Server Error"}`, false},
		{"server error quoting a refusal", broker + `failover HTTP 500: {"message":"no candidate routes found"}`, false},
		{"bad gateway", broker + "failover HTTP 502: <html>\n<title>502 Bad Gateway</title></html>", false},
		{"connection error after a refusal", broker + `failover request failed: dial tcp: connection refused (original: HTTP 422: {"message":"not enough liquidity to complete swap"})`, false},
		{"unparsable quote", broker + "failed to parse route response: unexpected end of JSON input", false},
		{"route building", "Broker swap route found but query failed: failed to build broker route: swapResult is nil", false},
		{"no broker client", "Broker swap route found but query failed: no client configured for broker osmosis-sqs", false},
		{"no detail", "Broker swap route found but broker query failed", false},
		{"no route", "No route found between chains for the requested tokens", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := brokerRefusedQuote(tt.message); got != tt.want {
				t.Errorf("brokerRefusedQuote(%q) = %t, want %t", tt.message, got, tt.want)
			}
		})
	}
}
