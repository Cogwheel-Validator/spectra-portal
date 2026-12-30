//go:build e2e

package e2e

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect/v2"
	v2beta "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta"
	v2betaconnect "github.com/Cogwheel-Validator/spectra-portal/pathfinder/rpc/services/pathfinder/v2beta/v2betaconnect"
	"github.com/pelletier/go-toml/v2"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/types/known/emptypb"
)

// maxRateLimitAttempts bounds how often one trade is re-requested after the
// pathfinder or its broker answered "rate limited".
const maxRateLimitAttempts = 5

// tradeToken is one token as it exists on one chain.
type tradeToken struct {
	ChainID     string
	Denom       string
	Symbol      string
	BaseDenom   string
	OriginChain string
	Decimals    int32
	IsNative    bool
}

// label is a readable, unique-per-chain name: the symbol, plus the origin
// chain for tokens that are not native (two USDCs can live on one chain).
func (tk tradeToken) label() string {
	if tk.IsNative {
		return tk.Symbol
	}
	return tk.Symbol + "@" + tk.OriginChain
}

// oneUnit is one whole token in base units, so every pair is quoted with a
// comparable, non-dust amount regardless of the token's decimals.
func (tk tradeToken) oneUnit() string {
	return "1" + strings.Repeat("0", int(tk.Decimals))
}

// assetKey identifies the underlying asset independent of the chain it is on.
func (tk tradeToken) assetKey() string {
	return tk.OriginChain + "|" + tk.BaseDenom
}

func (tk tradeToken) sameAsset(other tradeToken) bool {
	return tk.assetKey() == other.assetKey()
}

// tradeFixture holds everything TestAllTrades learned from the server under
// test plus the local fixtures, shared by every generated trade.
type tradeFixture struct {
	client v2betaconnect.FindPathServiceClient
	delay  time.Duration

	chainIDs []string
	tokens   map[string][]tradeToken // chain ID -> tokens on that chain
	// channels maps "<from chain>|<channel>" to the tokens allowed over that
	// channel, keyed by their denom on the sending chain. It is the server's
	// own statement of what a denom becomes after crossing a channel.
	channels map[string]map[string]*v2beta.TokenInfo

	addresses []*v2beta.ChainAddress // every test address for a supported chain
	addrOf    map[string]string      // chain ID -> test address
	// notTradable holds assetKeys the broker cannot quote (see test_cases.toml).
	notTradable map[string]string // assetKey -> reason
	// quotes records, per asset pair, which trades the broker quoted and which
	// it refused, for checkQuoteConsistency.
	quotes map[string]*quoteOutcome
}

// quoteOutcome is what the broker did with one asset pair across every route
// shape (chain combination) it was requested in.
type quoteOutcome struct {
	from, to tradeToken
	quoted   []string // subtest names the broker quoted
	refused  []string // subtest names the broker refused
	reason   string   // the broker's last refusal message
}

// notTradableEntry is one [[not_tradable]] entry of e2e/test_cases.toml.
type notTradableEntry struct {
	OriginChain string `toml:"origin_chain"`
	BaseDenom   string `toml:"base_denom"`
	Reason      string `toml:"reason"`
}

// loadNotTradable reads the [[not_tradable]] list from e2e/test_cases.toml.
func loadNotTradable(t *testing.T) map[string]string {
	t.Helper()
	raw, err := os.ReadFile("../../e2e/test_cases.toml")
	if err != nil {
		t.Fatalf("read test_cases.toml: %v", err)
	}
	var parsed struct {
		NotTradable []notTradableEntry `toml:"not_tradable"`
	}
	if err := toml.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("parse test_cases.toml: %v", err)
	}
	out := make(map[string]string, len(parsed.NotTradable))
	for _, entry := range parsed.NotTradable {
		out[entry.OriginChain+"|"+entry.BaseDenom] = entry.Reason
	}
	return out
}

// newTradeFixture asks the server under test for every chain, every token on
// it and every channel between chains. The trade list is generated from this,
// so new chains and tokens are covered without editing the test.
func newTradeFixture(t *testing.T) *tradeFixture {
	t.Helper()
	f := &tradeFixture{
		client:      NewFindPathClient(t),
		delay:       requestDelay(t),
		tokens:      make(map[string][]tradeToken),
		channels:    make(map[string]map[string]*v2beta.TokenInfo),
		addrOf:      make(map[string]string),
		notTradable: loadNotTradable(t),
		quotes:      make(map[string]*quoteOutcome),
	}
	query := NewQueryClient(t)
	// Generous: a rate limited server makes the setup queries wait their turn.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	chains, err := retryRateLimited(t, ctx, func(ctx context.Context) (*v2beta.ListSupportedChainsResponse, error) {
		return query.ListSupportedChains(ctx, &emptypb.Empty{})
	})
	if err != nil {
		t.Fatalf("list supported chains: %v", err)
	}
	f.chainIDs = slices.Clone(chains.GetChainIds())
	slices.Sort(f.chainIDs)

	for _, chainID := range f.chainIDs {
		tokens, err := retryRateLimited(t, ctx, func(ctx context.Context) (*v2beta.GetChainTokensResponse, error) {
			return query.GetChainTokens(ctx, &v2beta.GetChainTokensRequest{ChainId: chainID})
		})
		if err != nil {
			t.Fatalf("get chain tokens for %s: %v", chainID, err)
		}
		for _, td := range append(tokens.GetNativeTokens(), tokens.GetIbcTokens()...) {
			f.tokens[chainID] = append(f.tokens[chainID], tradeToken{
				ChainID:     chainID,
				Denom:       td.GetDenom(),
				Symbol:      td.GetSymbol(),
				BaseDenom:   td.GetBaseDenom(),
				OriginChain: td.GetOriginChain(),
				Decimals:    td.GetDecimals(),
				IsNative:    td.GetIsNative(),
			})
		}
		slices.SortFunc(f.tokens[chainID], func(a, b tradeToken) int { return strings.Compare(a.Denom, b.Denom) })

		info, err := retryRateLimited(t, ctx, func(ctx context.Context) (*v2beta.GetChainInfoResponse, error) {
			return query.GetChainInfo(ctx, &v2beta.GetChainInfoRequest{ChainId: chainID})
		})
		if err != nil {
			t.Fatalf("get chain info for %s: %v", chainID, err)
		}
		for _, route := range info.GetChainInfo().GetRoutes() {
			f.channels[chainID+"|"+route.GetChannelId()] = route.GetAllowedTokens()
		}

		// Send an address for every chain we have one for: the server accepts
		// extras, so one request yields the real (executable) route.
		if addr := TestAddresses[chainID]; addr != "" {
			f.addrOf[chainID] = addr
			f.addresses = append(f.addresses, &v2beta.ChainAddress{ChainId: chainID, Address: addr})
		}
	}
	return f
}

// TestAllTrades generates every possible trade the server knows about - each
// token on each chain to each other token on each chain - and checks that the
// pathfinder returns a consistent, executable route of the expected kind.
//
// Subtests are nested as <chain from>/<chain to>/<token>-><token>, so a slice
// of the matrix can be run with -run, e.g.:
//
//	-run 'TestAllTrades/osmosis-1/cosmoshub-4'
//
// Requests are sent back to back by default; set E2E_REQUEST_DELAY to pause
// between them (see requestDelayEnv). A request the server or its broker
// rejects as rate limited is retried after a wait either way. The full matrix
// is long, so run it with -timeout 0; it is skipped under -short.
//
// The pathfinder cannot know whether the broker has a market for a pair, so a
// swap the broker refuses to quote is not by itself a routing bug:
//   - Swaps of an asset listed under [[not_tradable]] in e2e/test_cases.toml
//     are skipped without being requested.
//   - Any other swap the broker refuses for lack of a market or liquidity is
//     skipped with the broker's reason, and judged at the end by
//     checkQuoteConsistency, which fails the test when the refusals look like a
//     pathfinder problem rather than a market one.
//   - Any other broker error (server error, connection failure, unknown denom)
//     fails the trade: see brokerRefusedQuote.
func TestAllTrades(t *testing.T) {
	if testing.Short() {
		t.Skip("TestAllTrades sends one request per token pair; skipped in -short mode")
	}
	f := newTradeFixture(t)

	for _, chainFrom := range f.chainIDs {
		t.Run(chainFrom, func(t *testing.T) {
			for _, chainTo := range f.chainIDs {
				t.Run(chainTo, func(t *testing.T) {
					for _, from := range f.tokens[chainFrom] {
						for _, to := range f.tokens[chainTo] {
							if chainFrom == chainTo && from.sameAsset(to) {
								continue // nothing to trade
							}
							t.Run(from.label()+"->"+to.label(), func(t *testing.T) {
								f.checkTrade(t, from, to)
							})
						}
					}
				})
			}
		})
	}

	f.checkQuoteConsistency(t)
}

// brokerHTTPFailure matches the error of a swap whose last broker request was
// answered with a non-200 status, capturing the status and the response body.
// Route-building failures and requests that never got an answer do not match.
var brokerHTTPFailure = regexp.MustCompile(
	`(?s)^Broker swap route found but query failed: broker query failed: \S+ query failed after \d+ attempts: ` +
		`(?:failover |request failed after \d+ retries: )?HTTP (\d{3}): (.*)$`)

// marketRefusals are the SQS messages (osmosis-labs/sqs, domain/errors.go) that
// say the pools cannot serve a swap of two denoms SQS does know.
var marketRefusals = []string{
	"no candidate routes found",
	"best we can do is no tokens out",
	"desired output cannot be produced by the available routes",
	"amount out is zero",
	"not enough liquidity to complete swap",
	"insufficient balance of token",
}

// brokerRefusedQuote reports whether a failed response is a confirmed market
// refusal: the broker answered with a client error (4xx) saying there is no
// market or not enough liquidity for the swap. Everything else - 5xx answers,
// connection errors, unknown denoms, route-building errors - is a failure. The
// response carries no code for this, so it is recognised by the error text.
func brokerRefusedQuote(errorMessage string) bool {
	match := brokerHTTPFailure.FindStringSubmatch(errorMessage)
	if match == nil || match[1][0] != '4' {
		return false
	}
	return slices.ContainsFunc(marketRefusals, func(refusal string) bool {
		return strings.Contains(match[2], refusal)
	})
}

// recordQuote notes whether the broker quoted the from -> to asset pair for
// the calling subtest.
func (f *tradeFixture) recordQuote(t *testing.T, from, to tradeToken, quoted bool, reason string) {
	t.Helper()
	key := from.assetKey() + "->" + to.assetKey()
	outcome := f.quotes[key]
	if outcome == nil {
		outcome = &quoteOutcome{from: from, to: to}
		f.quotes[key] = outcome
	}
	if quoted {
		outcome.quoted = append(outcome.quoted, t.Name())
		return
	}
	outcome.refused = append(outcome.refused, t.Name())
	outcome.reason = reason
}

// checkQuoteConsistency decides whether the swaps the broker refused are a
// market condition or a pathfinder bug. The broker's answer depends only on
// the two assets and the amount, never on which chains the trade starts and
// ends on, so:
//   - an asset pair quoted on one route shape but refused on another means the
//     pathfinder asked the broker something different for the same swap;
//   - an asset whose every swap was refused means the pathfinder is likely
//     sending a denom the broker does not know (or the asset has no market and
//     belongs in [[not_tradable]]).
//
// Both fail the test. Refusals that are consistent across shapes are logged.
func (f *tradeFixture) checkQuoteConsistency(t *testing.T) {
	t.Helper()
	keys := make([]string, 0, len(f.quotes))
	for key := range f.quotes {
		keys = append(keys, key)
	}
	slices.Sort(keys)

	quotedSwaps := make(map[string]int)   // assetKey -> swaps quoted
	refusedSwaps := make(map[string]int)  // assetKey -> swaps refused
	assetLabel := make(map[string]string) // assetKey -> readable name
	var refusedPairs, refusedTrades int
	for _, key := range keys {
		outcome := f.quotes[key]
		for _, tk := range []tradeToken{outcome.from, outcome.to} {
			assetLabel[tk.assetKey()] = tk.Symbol + "@" + tk.OriginChain
			quotedSwaps[tk.assetKey()] += len(outcome.quoted)
			refusedSwaps[tk.assetKey()] += len(outcome.refused)
		}
		if len(outcome.refused) == 0 {
			continue
		}
		pair := assetLabel[outcome.from.assetKey()] + " -> " + assetLabel[outcome.to.assetKey()]
		if len(outcome.quoted) > 0 {
			t.Errorf("broker quoted %s on some routes but refused it on others; the swap is the same, so the pathfinder is asking differently per route.\n  quoted:  %s\n  refused: %s\n  reason:  %s",
				pair, strings.Join(outcome.quoted, ", "), strings.Join(outcome.refused, ", "), outcome.reason)
			continue
		}
		refusedPairs++
		refusedTrades += len(outcome.refused)
		t.Logf("broker has no quote for %s (%d trades skipped): %s", pair, len(outcome.refused), outcome.reason)
	}

	assets := make([]string, 0, len(refusedSwaps))
	for asset := range refusedSwaps {
		assets = append(assets, asset)
	}
	slices.Sort(assets)
	for _, asset := range assets {
		if refusedSwaps[asset] > 0 && quotedSwaps[asset] == 0 {
			t.Errorf("the broker refused every swap involving %s (%d of them). Either the pathfinder sends the broker a wrong denom for it, or it has no market - then list it under [[not_tradable]] in e2e/test_cases.toml",
				assetLabel[asset], refusedSwaps[asset])
		}
	}
	if refusedTrades > 0 {
		t.Logf("%d trades across %d asset pairs were skipped because the broker would not quote them", refusedTrades, refusedPairs)
	}
}

// checkTrade requests one trade and asserts the route is found, is of the
// expected kind, is internally consistent and is executable.
func (f *tradeFixture) checkTrade(t *testing.T, from, to tradeToken) {
	t.Helper()
	if f.addrOf[from.ChainID] == "" || f.addrOf[to.ChainID] == "" {
		t.Skipf("no test address for %s or %s; add it to e2e/addresses.toml", from.ChainID, to.ChainID)
	}
	isSwap := !from.sameAsset(to)
	if isSwap {
		for _, tk := range []tradeToken{from, to} {
			if reason, listed := f.notTradable[tk.assetKey()]; listed {
				t.Skipf("%s is listed as not tradable on the broker in e2e/test_cases.toml: %s", tk.label(), reason)
			}
		}
	}

	msg := f.findPath(t, &v2beta.FindPathRequest{
		ChainFrom:      from.ChainID,
		TokenFromDenom: from.Denom,
		AmountIn:       from.oneUnit(),
		ChainTo:        to.ChainID,
		TokenToDenom:   to.Denom,
		Addresses:      f.addresses,
		SmartRoute:     true,
	})
	if !msg.GetSuccess() {
		if isSwap && brokerRefusedQuote(msg.GetErrorMessage()) {
			f.recordQuote(t, from, to, false, msg.GetErrorMessage())
			t.Skipf("broker refused to quote this swap (judged at the end of TestAllTrades): %s", msg.GetErrorMessage())
		}
		t.Fatalf("pathfinder returned no route: %s", msg.GetErrorMessage())
	}
	if isSwap {
		f.recordQuote(t, from, to, true, "")
	}
	if msg.GetResponseCode() != v2beta.ResponseCode_RESPONSE_CODE_OK {
		t.Errorf("response code = %s, want RESPONSE_CODE_OK", msg.GetResponseCode())
	}

	// The same asset on two chains is a pure IBC transfer; anything else needs a swap.
	var touched []string
	switch {
	case !isSwap && msg.GetDirect() != nil:
		legs := []*v2beta.IBCLeg{msg.GetDirect().GetTransfer()}
		f.checkLegs(t, "transfer", legs, from.ChainID, from.Denom, to.ChainID, to.Denom)
		touched = chainsOf(legs)
	case !isSwap && msg.GetIndirect() != nil:
		legs := msg.GetIndirect().GetLegs()
		f.checkLegs(t, "transfer", legs, from.ChainID, from.Denom, to.ChainID, to.Denom)
		f.checkIndirectMemo(t, msg.GetIndirect(), to.ChainID)
		touched = chainsOf(legs)
	case !isSwap:
		t.Fatalf("expected a direct or indirect route for the same asset, got a swap route")
	case msg.GetBrokerSwap() == nil:
		t.Fatalf("expected a broker_swap route for two different assets")
	default:
		touched = f.checkBrokerRoute(t, msg.GetBrokerSwap(), from, to)
	}

	// required_chains must be exactly the chains the route touches.
	want := uniqueSorted(append(touched, from.ChainID, to.ChainID))
	if got := uniqueSorted(msg.GetRequiredChains()); !slices.Equal(got, want) {
		t.Errorf("required_chains = %v, want %v (every chain the route touches)", got, want)
	}
}

// findPath sends the request, pacing by the configured delay and retrying
// when the pathfinder itself or the broker behind it reports a rate limit.
func (f *tradeFixture) findPath(t *testing.T, req *v2beta.FindPathRequest) *v2beta.FindPathResponse {
	t.Helper()
	for attempt := 1; ; attempt++ {
		if f.delay > 0 {
			time.Sleep(f.delay)
		}
		ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
		ctx, callInfo := connect.NewClientContext(ctx)
		resp, err := f.client.FindPath(ctx, req)
		cancel()

		wait, limitedBy := rateLimitWait(resp, err, callInfo, attempt)
		if limitedBy == "" || attempt == maxRateLimitAttempts {
			if err != nil {
				t.Fatalf("FindPath failed: %v", err)
			}
			if limitedBy != "" {
				t.Fatalf("still rate limited by %s after %d attempts; set %s to pace requests: %s",
					limitedBy, attempt, requestDelayEnv, resp.GetErrorMessage())
			}
			return resp
		}
		t.Logf("rate limited by %s; waiting %s before attempt %d/%d", limitedBy, wait, attempt+1, maxRateLimitAttempts)
		time.Sleep(wait)
	}
}

// rateLimitWait reports whether a FindPath outcome is a rate-limit rejection,
// by whom, and how long to wait before trying again.
func rateLimitWait(resp *v2beta.FindPathResponse, err error, info *connect.CallInfo, attempt int) (time.Duration, string) {
	if err != nil {
		if wait, limited := pathfinderRateLimit(err, info); limited {
			return wait, "the pathfinder"
		}
		return 0, ""
	}
	// The broker's limit surfaces as a failed route whose error quotes the
	// broker's HTTP status.
	if !resp.GetSuccess() && strings.Contains(resp.GetErrorMessage(), "HTTP 429") {
		return time.Duration(attempt) * 15 * time.Second, "the broker (SQS)"
	}
	return 0, ""
}

// pathfinderRateLimit reports whether err is the pathfinder's own rate limiter
// rejecting the request, and how long it asks the client to wait.
//
// The limiter answers HTTP 429, which connect maps to CodeUnavailable; a server
// that is simply down has the same code, so the 429 status or a Retry-After
// header is required as well.
func pathfinderRateLimit(err error, info *connect.CallInfo) (time.Duration, bool) {
	var connectErr *connect.Error
	if !errors.As(err, &connectErr) {
		return 0, false
	}
	code := connectErr.Code()
	if code != connect.CodeUnavailable && code != connect.CodeResourceExhausted {
		return 0, false
	}
	retryAfter := ""
	if info != nil {
		retryAfter = info.ResponseHeader().Get("Retry-After")
	}
	if retryAfter == "" && !strings.Contains(connectErr.Message(), "429") {
		return 0, false
	}
	if seconds, convErr := strconv.Atoi(retryAfter); convErr == nil && seconds > 0 {
		return time.Duration(seconds+1) * time.Second, true
	}
	return 30 * time.Second, true
}

// retryRateLimited runs a query against the pathfinder, waiting and retrying
// while its rate limiter rejects the request.
func retryRateLimited[T any](t *testing.T, ctx context.Context, call func(ctx context.Context) (T, error)) (T, error) {
	t.Helper()
	for attempt := 1; ; attempt++ {
		// A fresh CallInfo per attempt exposes the response headers (Retry-After).
		callCtx, info := connect.NewClientContext(ctx)
		result, err := call(callCtx)
		wait, limited := pathfinderRateLimit(err, info)
		if !limited || attempt == maxRateLimitAttempts {
			return result, err
		}
		t.Logf("rate limited by the pathfinder; waiting %s before attempt %d/%d", wait, attempt+1, maxRateLimitAttempts)
		time.Sleep(wait)
	}
}

// checkLegs asserts a chain of IBC legs is contiguous, runs fromChain ->
// toChain, and that the token entering as fromDenom arrives as toDenom
// according to the server's own channel data.
func (f *tradeFixture) checkLegs(t *testing.T, what string, legs []*v2beta.IBCLeg, fromChain, fromDenom, toChain, toDenom string) {
	t.Helper()
	if len(legs) == 0 || legs[0] == nil {
		t.Errorf("%s: route has no legs", what)
		return
	}
	chain, denom := fromChain, fromDenom
	for i, leg := range legs {
		if leg.GetFromChain() != chain {
			t.Errorf("%s leg %d starts on %s, want %s", what, i, leg.GetFromChain(), chain)
			return
		}
		if got := leg.GetToken().GetChainDenom(); got != denom {
			t.Errorf("%s leg %d (%s -> %s) carries %s, want %s", what, i, leg.GetFromChain(), leg.GetToChain(), got, denom)
			return
		}
		allowed, known := f.channels[leg.GetFromChain()+"|"+leg.GetChannel()]
		if !known {
			t.Errorf("%s leg %d uses %s on %s, which the server does not list as a channel", what, i, leg.GetChannel(), leg.GetFromChain())
			return
		}
		token, ok := allowed[denom]
		if !ok {
			t.Errorf("%s leg %d sends %s over %s on %s, but that channel does not allow it", what, i, denom, leg.GetChannel(), leg.GetFromChain())
			return
		}
		chain, denom = leg.GetToChain(), token.GetCounterpartDenom()
	}
	if chain != toChain {
		t.Errorf("%s ends on %s, want %s", what, chain, toChain)
	}
	if denom != toDenom {
		t.Errorf("%s arrives on %s as %s, want %s", what, toChain, denom, toDenom)
	}
}

// checkBrokerRoute asserts a swap route's legs, quote and execution data agree
// with each other and with the request. It returns the chains the route touches.
func (f *tradeFixture) checkBrokerRoute(t *testing.T, route *v2beta.BrokerSwapRoute, from, to tradeToken) []string {
	t.Helper()
	inbound, outbound, swap := route.GetInboundLegs(), route.GetOutboundLegs(), route.GetSwap()
	touched := append(chainsOf(inbound), chainsOf(outbound)...)
	if swap == nil {
		t.Errorf("swap route has no quote")
		return touched
	}
	if amount := swap.GetAmountOut(); amount == "" || amount == "0" {
		t.Errorf("swap quote has no output amount: %q", amount)
	}
	tokenIn, tokenOut := swap.GetTokenIn().GetChainDenom(), swap.GetTokenOut().GetChainDenom()

	// The broker chain is wherever the inbound legs end and the outbound legs begin.
	brokerChain := from.ChainID
	if len(inbound) > 0 {
		brokerChain = inbound[len(inbound)-1].GetToChain()
		f.checkLegs(t, "inbound", inbound, from.ChainID, from.Denom, brokerChain, tokenIn)
	} else if tokenIn != from.Denom {
		t.Errorf("swap input is %s but the request starts on the broker chain with %s", tokenIn, from.Denom)
	}
	if len(outbound) > 0 {
		if outbound[0].GetFromChain() != brokerChain {
			t.Errorf("outbound legs start on %s but the swap happens on %s", outbound[0].GetFromChain(), brokerChain)
		}
		f.checkLegs(t, "outbound", outbound, brokerChain, tokenOut, to.ChainID, to.Denom)
	} else {
		if brokerChain != to.ChainID {
			t.Errorf("route ends on %s with no outbound legs, want %s", brokerChain, to.ChainID)
		}
		if tokenOut != to.Denom {
			t.Errorf("swap output is %s but the request wants %s on the broker chain", tokenOut, to.Denom)
		}
	}

	f.checkBrokerExecution(t, route, brokerChain, to.ChainID)
	return touched
}

// wasmCall is the part of the swap contract call (ibc-hooks memo or direct
// contract message) the test inspects.
type wasmCall struct {
	Contract string `json:"contract"`
	Msg      struct {
		SwapAndAction struct {
			UserSwap struct {
				SwapExactAssetIn struct {
					Operations []struct {
						DenomIn  string `json:"denom_in"`
						DenomOut string `json:"denom_out"`
					} `json:"operations"`
				} `json:"swap_exact_asset_in"`
			} `json:"user_swap"`
			MinAsset struct {
				Native struct {
					Denom string `json:"denom"`
				} `json:"native"`
			} `json:"min_asset"`
			PostSwapAction struct {
				IBCTransfer *struct {
					IBCInfo struct {
						Memo           string `json:"memo"`
						Receiver       string `json:"receiver"`
						RecoverAddress string `json:"recover_address"`
						SourceChannel  string `json:"source_channel"`
					} `json:"ibc_info"`
				} `json:"ibc_transfer"`
				Transfer *struct {
					ToAddress string `json:"to_address"`
				} `json:"transfer"`
			} `json:"post_swap_action"`
		} `json:"swap_and_action"`
	} `json:"msg"`
}

// memoNode is one level of an IBC memo: either a PFM forward or a wasm call.
type memoNode struct {
	Wasm    *wasmCall   `json:"wasm"`
	Forward *forwardHop `json:"forward"`
}

// forwardHop is a packet-forward-middleware hop, optionally followed by more.
type forwardHop struct {
	Channel  string    `json:"channel"`
	Port     string    `json:"port"`
	Receiver string    `json:"receiver"`
	Next     *memoNode `json:"next"`
}

// checkForwards walks a chain of PFM forwards and asserts it follows legs hop
// by hop, ending with finalReceiver. It returns whatever follows the last
// forward (nil, or a node carrying a wasm call).
func checkForwards(t *testing.T, what string, node *memoNode, legs []*v2beta.IBCLeg, finalReceiver string) *memoNode {
	t.Helper()
	for i, leg := range legs {
		if node == nil || node.Forward == nil {
			t.Errorf("%s: memo has no forward for hop %s -> %s over %s", what, leg.GetFromChain(), leg.GetToChain(), leg.GetChannel())
			return nil
		}
		hop := node.Forward
		if hop.Channel != leg.GetChannel() {
			t.Errorf("%s: memo forwards %s -> %s over %s, want %s", what, leg.GetFromChain(), leg.GetToChain(), hop.Channel, leg.GetChannel())
		}
		if hop.Port != leg.GetPort() {
			t.Errorf("%s: memo forwards %s -> %s on port %q, want %q", what, leg.GetFromChain(), leg.GetToChain(), hop.Port, leg.GetPort())
		}
		if i == len(legs)-1 && finalReceiver != "" && hop.Receiver != finalReceiver {
			t.Errorf("%s: memo delivers to %s on %s, want %s", what, hop.Receiver, leg.GetToChain(), finalReceiver)
		}
		node = hop.Next
	}
	return node
}

// checkIndirectMemo asserts the PFM memo of a multi-hop transfer forwards
// along the route's remaining legs to the receiver on the destination chain.
func (f *tradeFixture) checkIndirectMemo(t *testing.T, route *v2beta.IndirectRoute, toChain string) {
	t.Helper()
	if !route.GetSupportsPfm() {
		return
	}
	if route.GetPfmMemo() == "" {
		t.Errorf("route supports PFM but carries no PFM memo")
		return
	}
	var memo memoNode
	if err := json.Unmarshal([]byte(route.GetPfmMemo()), &memo); err != nil {
		t.Errorf("PFM memo is not valid JSON: %v", err)
		return
	}
	// The first leg is the transfer the user signs; the memo covers the rest.
	if rest := checkForwards(t, "PFM memo", &memo, route.GetLegs()[1:], f.addrOf[toChain]); rest != nil {
		t.Errorf("PFM memo continues past the destination chain %s", toChain)
	}
}

// checkBrokerExecution asserts the data a client signs actually performs the
// route the response describes: the right swap, then delivery along the
// outbound legs to the user's addresses.
func (f *tradeFixture) checkBrokerExecution(t *testing.T, route *v2beta.BrokerSwapRoute, brokerChain, toChain string) {
	t.Helper()
	exec, swap := route.GetExecution(), route.GetSwap()
	inbound, outbound := route.GetInboundLegs(), route.GetOutboundLegs()
	if exec == nil {
		t.Errorf("swap route has no execution data")
		return
	}

	// Find the contract call: sent directly when the route starts on the broker
	// chain, otherwise carried in the IBC memo behind the remaining inbound hops.
	var call *wasmCall
	if len(inbound) == 0 {
		if exec.GetMemo() != "" {
			t.Errorf("route starts on the broker chain but carries an IBC memo")
		}
		if exec.GetSmartContractData() == nil {
			t.Errorf("route starts on the broker chain but has no smart contract data")
			return
		}
		raw, err := protojson.Marshal(exec.GetSmartContractData())
		if err != nil {
			t.Errorf("marshal smart contract data: %v", err)
			return
		}
		call = &wasmCall{}
		if err := json.Unmarshal(raw, call); err != nil {
			t.Errorf("decode smart contract data: %v", err)
			return
		}
	} else {
		if exec.GetSmartContractData() != nil {
			t.Errorf("route starts off the broker chain but carries smart contract data")
		}
		if exec.GetMemo() == "" {
			t.Errorf("route starts off the broker chain but has no IBC memo")
			return
		}
		if exec.GetIbcReceiver() == "" {
			t.Errorf("IBC memo route has no ibc_receiver for the first transfer")
		}
		var memo memoNode
		if err := json.Unmarshal([]byte(exec.GetMemo()), &memo); err != nil {
			t.Errorf("IBC memo is not valid JSON: %v", err)
			return
		}
		// The first inbound leg is the transfer the user signs; the memo must
		// forward along the remaining inbound legs and then call the contract.
		rest := checkForwards(t, "inbound memo", &memo, inbound[1:], "")
		if rest == nil || rest.Wasm == nil {
			t.Errorf("IBC memo does not reach a wasm contract call after the inbound hops")
			return
		}
		call = rest.Wasm
	}

	action := call.Msg.SwapAndAction
	tokenIn, tokenOut := swap.GetTokenIn().GetChainDenom(), swap.GetTokenOut().GetChainDenom()
	if call.Contract == "" {
		t.Errorf("contract call has no contract address")
	}
	if ops := action.UserSwap.SwapExactAssetIn.Operations; len(ops) == 0 {
		t.Errorf("contract call has no swap operations")
	} else {
		if ops[0].DenomIn != tokenIn {
			t.Errorf("contract swaps from %s, want the quoted input %s", ops[0].DenomIn, tokenIn)
		}
		if ops[len(ops)-1].DenomOut != tokenOut {
			t.Errorf("contract swaps into %s, want the quoted output %s", ops[len(ops)-1].DenomOut, tokenOut)
		}
	}
	if action.MinAsset.Native.Denom != tokenOut {
		t.Errorf("contract min_asset is %s, want the quoted output %s", action.MinAsset.Native.Denom, tokenOut)
	}

	post := action.PostSwapAction
	if len(outbound) == 0 {
		// Swap output stays on the broker chain.
		if post.Transfer == nil {
			t.Errorf("route ends on the broker chain but the contract does not transfer to the user")
		} else if post.Transfer.ToAddress != f.addrOf[toChain] {
			t.Errorf("contract pays %s, want the %s address %s", post.Transfer.ToAddress, toChain, f.addrOf[toChain])
		}
		return
	}

	if post.IBCTransfer == nil {
		t.Errorf("route has outbound legs but the contract does not IBC-transfer the swap output")
		return
	}
	info := post.IBCTransfer.IBCInfo
	first := outbound[0]
	if info.SourceChannel != first.GetChannel() {
		t.Errorf("contract sends the output over %s, want %s (%s -> %s)", info.SourceChannel, first.GetChannel(), first.GetFromChain(), first.GetToChain())
	}
	// The first hop must land on an address of the chain it goes to.
	if want := f.addrOf[first.GetToChain()]; info.Receiver != want {
		t.Errorf("contract sends the output to %s on %s, want %s", info.Receiver, first.GetToChain(), want)
	}
	if want := f.addrOf[brokerChain]; info.RecoverAddress != want {
		t.Errorf("contract recover address is %s, want the %s address %s", info.RecoverAddress, brokerChain, want)
	}

	if len(outbound) == 1 {
		if info.Memo != "" {
			t.Errorf("single outbound hop should carry no forward memo, got %s", info.Memo)
		}
		return
	}
	if info.Memo == "" {
		t.Errorf("route has %d outbound legs but the contract's transfer carries no forward memo", len(outbound))
		return
	}
	var forward memoNode
	if err := json.Unmarshal([]byte(info.Memo), &forward); err != nil {
		t.Errorf("outbound forward memo is not valid JSON: %v", err)
		return
	}
	if rest := checkForwards(t, "outbound memo", &forward, outbound[1:], f.addrOf[toChain]); rest != nil {
		t.Errorf("outbound forward memo continues past the destination chain %s", toChain)
	}
}

// chainsOf returns every chain a list of legs starts or ends on.
func chainsOf(legs []*v2beta.IBCLeg) []string {
	chains := make([]string, 0, 2*len(legs))
	for _, leg := range legs {
		chains = append(chains, leg.GetFromChain(), leg.GetToChain())
	}
	return chains
}

func uniqueSorted(values []string) []string {
	out := slices.Clone(values)
	slices.Sort(out)
	return slices.Compact(out)
}

// String keeps failure output readable when a token is printed with %v.
func (tk tradeToken) String() string {
	return fmt.Sprintf("%s on %s", tk.label(), tk.ChainID)
}
