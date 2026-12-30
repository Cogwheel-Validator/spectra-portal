import type { ClientChain } from "@/components/modules/tomlTypes";

// Gas set aside for transaction fees before anything can be simulated. Both are upper
// estimates that already include sendTransaction()'s gas adjustment.
/** One IBC transfer, including a long forwarding or swap memo */
const TRANSFER_GAS = 500_000;
/** Everything a route can sign on a DEX chain: a contract swap, or a swap and a transfer */
const DEX_GAS = 3_000_000;

/**
 * How much of a token has to stay in the wallet to pay the fees of a transfer that starts
 * on this chain.
 *
 * @returns the reserve in base units, 0 unless the token is the one sendTransaction()
 *     pays fees with (the chain's first fee currency)
 */
export function feeReserve(chain: ClientChain | undefined, denom: string): bigint {
    const feeCurrency = chain?.keplr_chain_config.fee_currencies[0];
    if (!chain || !feeCurrency || feeCurrency.coin_minimal_denom !== denom) return 0n;
    const gas = chain.is_dex ? DEX_GAS : TRANSFER_GAS;
    return BigInt(Math.ceil(gas * feeCurrency.gas_price_step.average));
}

/** Balance that can be sent after setting the fee reserve aside, in base units */
export function spendableBalance(
    balance: bigint,
    chain: ClientChain | undefined,
    denom: string,
): bigint {
    const reserve = feeReserve(chain, denom);
    return balance > reserve ? balance - reserve : 0n;
}
