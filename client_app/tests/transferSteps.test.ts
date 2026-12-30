import { describe, expect, test } from "vitest";
import {
    endsWithWalletSwap,
    generateStepsFromResponse,
    withSwapOutput,
} from "@/context/transferContext";
import {
    MsgSplitRouteSwapExactAmountInResponse,
    MsgSwapExactAmountInResponse,
} from "@/lib/generated/osmosis/osmosis/poolmanager/v1beta1/tx";
import type { FindPathResponse } from "@/lib/generated/pathfinder/v2beta/pathfinder_v2beta_find_path_pb";
import { readSwapOutput } from "@/lib/osmosis/swapOutput";

const RECIPIENT = "osmo1recipient";

const leg = (fromChain: string, toChain: string) => ({
    fromChain,
    toChain,
    channel: "channel-0",
    port: "transfer",
    amount: "1000",
    token: { chainDenom: "utoken" },
});

const swapRoute = (
    path: string[],
    inboundLegs: ReturnType<typeof leg>[],
    outboundLegs: ReturnType<typeof leg>[],
    execution?: object,
) =>
    ({
        success: true,
        route: {
            case: "brokerSwap",
            value: {
                path,
                inboundLegs,
                outboundLegs,
                execution,
                swap: {
                    amountIn: "1000",
                    amountOut: "990",
                    tokenIn: { chainDenom: "ibc/ATOM" },
                    tokenOut: { chainDenom: "uosmo" },
                },
            },
        },
    }) as unknown as FindPathResponse;

const hubToOsmosis = swapRoute(
    ["cosmoshub-4", "osmosis-1"],
    [leg("cosmoshub-4", "osmosis-1")],
    [],
);
const hubToJuno = swapRoute(
    ["cosmoshub-4", "osmosis-1", "juno-1"],
    [leg("cosmoshub-4", "osmosis-1")],
    [leg("osmosis-1", "juno-1")],
);

describe("manual swap that ends on the DEX chain", () => {
    test("keeps the input in the wallet and sends the output to a custom recipient", () => {
        const steps = generateStepsFromResponse(hubToOsmosis, "manual", RECIPIENT);
        expect(steps.map((s) => s.type)).toEqual(["ibc_transfer", "swap", "send"]);
        expect(steps[0].keepInWallet).toBe(true);
        expect(steps[2]).toMatchObject({
            fromChain: "osmosis-1",
            toChain: "osmosis-1",
            metadata: { denom: "uosmo", recipient: RECIPIENT },
        });
        // The quote is not what the swap pays, so there is no amount until it ran
        expect(steps[2].metadata?.amount).toBeUndefined();
    });

    test("needs no extra step for the connected wallet", () => {
        const steps = generateStepsFromResponse(hubToOsmosis, "manual");
        expect(steps.map((s) => s.type)).toEqual(["ibc_transfer", "swap"]);
    });

    test("needs the destination wallet", () => {
        expect(endsWithWalletSwap(hubToOsmosis, "manual")).toBe(true);
        expect(endsWithWalletSwap(hubToJuno, "manual")).toBe(false);
        const smart = swapRoute(["cosmoshub-4", "osmosis-1"], [leg("cosmoshub-4", "osmosis-1")], [], {
            usesWasm: true,
            memo: "{}",
        });
        expect(endsWithWalletSwap(smart, "smart")).toBe(false);
    });
});


test("an outbound transfer pays the custom recipient itself", () => {
    const steps = generateStepsFromResponse(hubToJuno, "manual", "juno1recipient");
    expect(steps.map((s) => s.type)).toEqual(["ibc_transfer", "swap", "ibc_transfer"]);
    expect(steps[0].keepInWallet).toBe(true);
    expect(steps[2].keepInWallet).toBeUndefined();
});

test("the send step gets the amount the swap paid out", () => {
    const steps = generateStepsFromResponse(hubToOsmosis, "manual", RECIPIENT);
    const updated = withSwapOutput(steps, 1, "987");
    expect(updated[2].metadata).toEqual({ denom: "uosmo", recipient: RECIPIENT, amount: "987" });
    expect(steps[2].metadata?.amount).toBeUndefined();

    const outbound = generateStepsFromResponse(hubToJuno, "manual");
    expect(withSwapOutput(outbound, 1, "987")).toEqual(outbound);
});

test("reads the swap output from the transaction's message responses", () => {
    const single = {
        typeUrl: "/osmosis.poolmanager.v1beta1.MsgSwapExactAmountInResponse",
        value: MsgSwapExactAmountInResponse.encode({ tokenOutAmount: "987" }).finish(),
    };
    const split = {
        typeUrl: "/osmosis.poolmanager.v1beta1.MsgSplitRouteSwapExactAmountInResponse",
        value: MsgSplitRouteSwapExactAmountInResponse.encode({ tokenOutAmount: "42" }).finish(),
    };
    expect(readSwapOutput([single])).toBe("987");
    expect(readSwapOutput([split])).toBe("42");
    expect(readSwapOutput([{ typeUrl: "/other", value: new Uint8Array() }])).toBeUndefined();
    expect(readSwapOutput()).toBeUndefined();
});
