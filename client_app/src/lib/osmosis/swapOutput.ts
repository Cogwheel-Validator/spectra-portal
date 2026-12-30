import {
    MsgSplitRouteSwapExactAmountInResponse,
    MsgSwapExactAmountInResponse,
} from "@/lib/generated/osmosis/osmosis/poolmanager/v1beta1/tx";

/** Message response of an executed transaction, as returned by cosmjs */
export interface MsgResponse {
    readonly typeUrl: string;
    readonly value: Uint8Array;
}

const DECODERS: Record<string, (value: Uint8Array) => { tokenOutAmount: string }> = {
    "/osmosis.poolmanager.v1beta1.MsgSwapExactAmountInResponse": (value) =>
        MsgSwapExactAmountInResponse.decode(value),
    "/osmosis.poolmanager.v1beta1.MsgSplitRouteSwapExactAmountInResponse": (value) =>
        MsgSplitRouteSwapExactAmountInResponse.decode(value),
};

/**
 * Reads how much an executed Osmosis swap actually paid out.
 * @returns the output in base units, or undefined when there is no swap response
 */
export function readSwapOutput(responses: readonly MsgResponse[] = []): string | undefined {
    for (const { typeUrl, value } of responses) {
        const amount = DECODERS[typeUrl]?.(value).tokenOutAmount;
        if (amount) return amount;
    }
    return undefined;
}
