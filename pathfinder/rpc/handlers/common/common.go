// Package common holds the dependencies and helpers shared by every
// versioned RPC handler package.
package common

import (
	"fmt"
	"strings"

	"connectrpc.com/connect/v2"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/router"
	"github.com/Cogwheel-Validator/spectra-portal/pathfinder/router/denomresolver"
	"github.com/btcsuite/btcutil/bech32"
	"github.com/rs/zerolog"
)

// Deps bundles what a handler needs to serve requests.
type Deps struct {
	Pathfinder    *router.Pathfinder
	DenomResolver *denomresolver.DenomResolver
	Logger        zerolog.Logger
}

// ResolveDenoms resolves the source token denom and infers or resolves the
// destination token denom. An empty tokenTo defaults to the same token on the
// destination chain (bridging without swap). Errors are returned as
// connect.CodeInvalidArgument.
func (d Deps) ResolveDenoms(chainFrom, tokenFrom, chainTo, tokenTo string) (string, string, error) {
	resolvedFromDenom, err := d.DenomResolver.ResolveToChainDenom(chainFrom, tokenFrom)
	if err != nil {
		return "", "", connect.NewError(connect.CodeInvalidArgument,
			fmt.Errorf("could not resolve source token '%s' on chain '%s': %w",
				tokenFrom, chainFrom, err).Error(),
		)
	}

	var resolvedToDenom string
	if tokenTo == "" {
		resolvedToDenom, err = d.DenomResolver.InferTokenToDenom(chainFrom, resolvedFromDenom, chainTo)
		if err != nil {
			return "", "", connect.NewError(connect.CodeInvalidArgument,
				fmt.Errorf("could not infer destination token: %w", err).Error())
		}
	} else {
		resolvedToDenom, err = d.DenomResolver.ResolveToChainDenom(chainTo, tokenTo)
		if err != nil {
			return "", "", connect.NewError(connect.CodeInvalidArgument,
				fmt.Errorf("could not resolve destination token '%s' on chain '%s': %w",
					tokenTo, chainTo, err).Error(),
			)
		}
	}

	return resolvedFromDenom, resolvedToDenom, nil
}

// ValidateAmount checks that an amount is a positive integer in base units with
// no sign, decimal point or leading zeros (the same rule as the proto
// is_positive_integer constraint). In-process callers skip protovalidate, so
// handlers must call this themselves.
func ValidateAmount(amount string) error {
	if amount == "" || amount[0] < '1' || amount[0] > '9' {
		return fmt.Errorf("amount_in must be a positive integer")
	}
	for i := 1; i < len(amount); i++ {
		if amount[i] < '0' || amount[i] > '9' {
			return fmt.Errorf("amount_in must be a positive integer")
		}
	}
	return nil
}

// ValidateBech32Address validates that an address is a valid bech32 address
// Returns the prefix if valid, or an error if invalid
func ValidateBech32Address(address string) (string, error) {
	if address == "" {
		return "", fmt.Errorf("address is empty")
	}

	// Check minimum length (prefix + "1" + data + checksum)
	if len(address) < 10 {
		return "", fmt.Errorf("address too short (minimum 10 characters)")
	}

	// Check for separator
	sepIdx := strings.LastIndex(address, "1")
	if sepIdx < 1 {
		return "", fmt.Errorf("missing bech32 separator '1'")
	}

	// Validate the prefix (human-readable part)
	prefix := address[:sepIdx]
	if prefix == "" {
		return "", fmt.Errorf("empty bech32 prefix")
	}

	// Try to decode as bech32 - this validates the checksum
	decodedPrefix, data, err := bech32.Decode(address)
	if err != nil {
		return "", fmt.Errorf("invalid bech32 address (checksum failed): %w", err)
	}

	// Verify decoded prefix matches
	if decodedPrefix != prefix {
		return "", fmt.Errorf("bech32 prefix mismatch")
	}

	// Verify data is not empty (should be 20 or 32 bytes for cosmos addresses)
	if len(data) == 0 {
		return "", fmt.Errorf("empty address data")
	}

	return prefix, nil
}
