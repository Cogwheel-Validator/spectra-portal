// Ledger signing tests.
//
// A Ledger can't sign protobuf, so Cosmos chains get Amino JSON
// (SIGN_MODE_LEGACY_AMINO_JSON) and Injective gets EIP-712 typed data. In both cases the
// chain rebuilds what it expects to be signed from the protobuf it receives, and any
// difference fails with "signature verification failed ... unauthorized".
//
// The fixtures in ./fixtures/ledger were produced by each chain's own verification code
// (cosmossdk.io/x/tx aminojson, and Injective's ante EIP-712 builder) fed with the exact
// protobuf bytes the app broadcasts, using the versions noted in each fixture. If a test
// here fails, a real Ledger signature for that message would be rejected on chain.

import { type AminoMsg, makeSignDoc, serializeSignDoc } from "@cosmjs/amino";
import { fromUtf8 } from "@cosmjs/encoding";
import type { EncodeObject } from "@cosmjs/proto-signing";
import { Any } from "cosmjs-types/google/protobuf/any";
import { ClientState as TendermintClientState } from "cosmjs-types/ibc/lightclients/tendermint/v1/tendermint";
import { describe, expect, test } from "vitest";
import { getEip712TypedData } from "@/lib/injective/eip712";
import { latestHeightFromClientState, withEip712TimeoutHeights } from "@/lib/injective/ledger";
import { createSigningTypes } from "@/lib/signingTypes";
import {
    createIbcTransferMessage,
    createSplitRouteSwapMessage,
    createSwapMessage,
} from "@/lib/transactionMessages";
import aminoFixtures from "./fixtures/ledger/amino-sign-bytes.json";
import eip712Fixtures from "./fixtures/ledger/injective-eip712.json";

const { registry, aminoTypes } = createSigningTypes();

const IBC_ATOM = "ibc/27394FB092D2ECCD56123C74F36E4C1F926001CEADA9CA97EA622B25F41E5EB2";
const TIMEOUT_TIMESTAMP = 1759420000000000000n;

function withTimeoutTimestamp(message: EncodeObject, timeoutTimestamp: bigint): EncodeObject {
    return { ...message, value: { ...message.value, timeoutTimestamp } };
}

function aminoSignBytes(
    message: EncodeObject,
    chainId: string,
    memo: string,
    fee: { amount: { denom: string; amount: string }[]; gas: string },
): string {
    const doc = makeSignDoc([aminoTypes.toAmino(message)], fee, chainId, memo, 450997, 239);
    return fromUtf8(serializeSignDoc(doc));
}

const atomoneTransfer = withTimeoutTimestamp(
    createIbcTransferMessage("atone1signer", "osmo1receiver", "channel-2", "transfer", {
        amount: "1000000",
        denom: "uatone",
    }),
    TIMEOUT_TIMESTAMP,
);
const atomoneTransferWithMemo = withTimeoutTimestamp(
    createIbcTransferMessage(
        "atone1signer",
        "osmo1receiver",
        "channel-2",
        "transfer",
        { amount: "1000000", denom: "uatone" },
        '{"wasm":{"contract":"osmo1c","msg":{}}}',
    ),
    TIMEOUT_TIMESTAMP,
);
const osmosisSwap = createSwapMessage(
    "osmo1signer",
    { amount: "264432000", denom: IBC_ATOM },
    [
        { poolId: 1464, tokenOutDenom: "uosmo" },
        { poolId: 1094, tokenOutDenom: "ibc/903A" },
    ],
    "3640894367",
);
const osmosisSwapZeroMin = createSwapMessage(
    "osmo1signer",
    { amount: "1", denom: "uosmo" },
    [{ poolId: 1, tokenOutDenom: IBC_ATOM }],
    "0",
);
const osmosisSplitRouteSwap = createSplitRouteSwapMessage(
    "osmo1signer",
    IBC_ATOM,
    [
        {
            pools: [
                { poolId: 1464, tokenOutDenom: "uosmo" },
                { poolId: 2, tokenOutDenom: "uion" },
            ],
            tokenInAmount: "600000",
        },
        { pools: [{ poolId: 1135, tokenOutDenom: "uion" }], tokenInAmount: "400000" },
    ],
    "12345",
);

describe("Amino JSON sign bytes match what the chain rebuilds (Ledger)", () => {
    const atomoneFee = { amount: [{ denom: "uphoton", amount: "5000" }], gas: "200000" };
    const osmosisFee = { amount: [{ denom: "uosmo", amount: "5000" }], gas: "300000" };

    test.each([
        ["AtomOne MsgTransfer", atomoneTransfer, aminoFixtures.atomone.msgTransfer],
        [
            "AtomOne MsgTransfer with memo",
            atomoneTransferWithMemo,
            aminoFixtures.atomone.msgTransferWithMemo,
        ],
    ])("%s", (_, message, expected) => {
        expect(aminoSignBytes(message, "atomone-1", "Spectra IBC transfer", atomoneFee)).toBe(
            expected,
        );
    });

    test.each([
        ["Osmosis MsgSwapExactAmountIn", osmosisSwap, aminoFixtures.osmosis.swapExactAmountIn],
        [
            "Osmosis MsgSwapExactAmountIn with zero min out",
            osmosisSwapZeroMin,
            aminoFixtures.osmosis.swapExactAmountInZeroMin,
        ],
        [
            "Osmosis MsgSplitRouteSwapExactAmountIn",
            osmosisSplitRouteSwap,
            aminoFixtures.osmosis.splitRouteSwapExactAmountIn,
        ],
    ])("%s", (_, message, expected) => {
        expect(aminoSignBytes(message, "osmosis-1", "Spectra Osmosis Swap", osmosisFee)).toBe(
            expected,
        );
    });
});

// After an Amino signature, cosmjs rebuilds the tx body from the *signed* Amino messages
// (fromAmino), so that conversion must give back exactly the protobuf we started with.
describe("Amino converters round-trip to identical protobuf", () => {
    test.each([
        ["MsgTransfer", atomoneTransfer],
        ["MsgTransfer with memo", atomoneTransferWithMemo],
        ["MsgSwapExactAmountIn", osmosisSwap],
        ["MsgSwapExactAmountIn with zero min out", osmosisSwapZeroMin],
        ["MsgSplitRouteSwapExactAmountIn", osmosisSplitRouteSwap],
    ])("%s", (_, message) => {
        const amino: AminoMsg = JSON.parse(JSON.stringify(aminoTypes.toAmino(message)));
        expect(registry.encode(aminoTypes.fromAmino(amino))).toEqual(registry.encode(message));
    });
});

describe("Injective EIP-712 typed data matches what the chain verifies (Ledger)", () => {
    const fee = { amount: [{ denom: "inj", amount: "100000000000000" }], gas: "200000" };

    function injectiveTypedData(
        message: EncodeObject,
        latestHeight: { revisionNumber: bigint; revisionHeight: bigint },
    ) {
        const [filled] = withEip712TimeoutHeights(
            [message],
            new Map([[`transfer/${message.value.sourceChannel}`, latestHeight]]),
        );
        const typedData = getEip712TypedData({
            aminoMsgs: [aminoTypes.toAmino(filled)],
            accountNumber: 12345n,
            sequence: 7,
            timeoutHeight: 0,
            chainId: "injective-1",
            memo: "Spectra IBC transfer",
            fee,
            evmChainId: 1,
        });
        // What reaches the wallet: undefined values are dropped.
        return JSON.parse(JSON.stringify(typedData));
    }

    test.each([
        [
            "MsgTransfer",
            withTimeoutTimestamp(
                createIbcTransferMessage("inj1sender", "osmo1receiver", "channel-8", "transfer", {
                    amount: "1000000000000000000",
                    denom: "inj",
                }),
                TIMEOUT_TIMESTAMP,
            ),
            { revisionNumber: 1n, revisionHeight: 23456789n },
            eip712Fixtures.msgTransfer.typedData,
        ],
        [
            "MsgTransfer with PFM memo",
            withTimeoutTimestamp(
                createIbcTransferMessage(
                    "inj1sender",
                    "osmo1receiver",
                    "channel-8",
                    "transfer",
                    { amount: "5", denom: "peggy0xdAC17F958D2ee523a2206206994597C13D831ec7" },
                    '{"forward":{"receiver":"cosmos1x","port":"transfer","channel":"channel-141"}}',
                ),
                TIMEOUT_TIMESTAMP + 1n,
            ),
            { revisionNumber: 1n, revisionHeight: 1n },
            eip712Fixtures.msgTransferWithPfmMemo.typedData,
        ],
        [
            // Chain ids without a `-N` suffix (e.g. `celestia`) are on revision 0.
            "MsgTransfer to a revision-0 counterparty",
            withTimeoutTimestamp(
                createIbcTransferMessage(
                    "inj1sender",
                    "celestia1receiver",
                    "channel-152",
                    "transfer",
                    { amount: "1000", denom: "inj" },
                ),
                TIMEOUT_TIMESTAMP,
            ),
            { revisionNumber: 0n, revisionHeight: 8000000n },
            eip712Fixtures.msgTransferRevision0Counterparty.typedData,
        ],
    ])("%s", (_, message, latestHeight, expected) => {
        const typedData = injectiveTypedData(message, latestHeight);

        // Field order inside each type is part of the type hash, so compare exactly.
        for (const [name, fields] of Object.entries(expected.types)) {
            expect(typedData.types[name], name).toEqual(fields);
        }
        expect(Object.keys(typedData.types).sort()).toEqual(Object.keys(expected.types).sort());
        expect(typedData.primaryType).toBe(expected.primaryType);
        expect(typedData.message).toEqual(expected.message);
        expect(typedData.domain).toEqual(expected.domain);
    });
});

describe("withEip712TimeoutHeights", () => {
    const heights = new Map([
        ["transfer/channel-8", { revisionNumber: 1n, revisionHeight: 100n }],
    ]);
    const transfer = createIbcTransferMessage("inj1sender", "osmo1receiver", "channel-8", "transfer", {
        amount: "1",
        denom: "inj",
    });

    test("replaces a zero timeout height with the client height plus the offset", () => {
        const [filled] = withEip712TimeoutHeights([transfer], heights);
        expect(filled.value.timeoutHeight).toEqual({
            revisionNumber: 1n,
            revisionHeight: 10_000_100n,
        });
    });

    test("uses revision 1 for a revision-0 counterparty", () => {
        const [filled] = withEip712TimeoutHeights(
            [transfer],
            new Map([["transfer/channel-8", { revisionNumber: 0n, revisionHeight: 100n }]]),
        );
        expect(filled.value.timeoutHeight).toEqual({
            revisionNumber: 1n,
            revisionHeight: 10_000_100n,
        });
    });

    test("rejects an explicit timeout height with a zero field", () => {
        const explicit = {
            ...transfer,
            value: { ...transfer.value, timeoutHeight: { revisionNumber: 0n, revisionHeight: 5n } },
        };
        expect(() => withEip712TimeoutHeights([explicit], heights)).toThrow(
            "needs a non-zero revision number and height",
        );
    });

    test("keeps an explicit timeout height", () => {
        const explicit = {
            ...transfer,
            value: { ...transfer.value, timeoutHeight: { revisionNumber: 2n, revisionHeight: 5n } },
        };
        expect(withEip712TimeoutHeights([explicit], heights)).toEqual([explicit]);
    });

    test("leaves non-transfer messages alone", () => {
        expect(withEip712TimeoutHeights([osmosisSwap], new Map())).toEqual([osmosisSwap]);
    });

    test("throws when the channel's client height is unknown", () => {
        expect(() => withEip712TimeoutHeights([transfer], new Map())).toThrow(
            "No client height for transfer/channel-8",
        );
    });
});

describe("latestHeightFromClientState", () => {
    const tendermintClientState = (revisionHeight: bigint) =>
        Any.fromPartial({
            typeUrl: "/ibc.lightclients.tendermint.v1.ClientState",
            value: TendermintClientState.encode(
                TendermintClientState.fromPartial({
                    chainId: "osmosis-1",
                    latestHeight: { revisionNumber: 1n, revisionHeight },
                }),
            ).finish(),
        });

    test("reads the latest height of a Tendermint client", () => {
        expect(latestHeightFromClientState("transfer/channel-8", tendermintClientState(42n))).toEqual(
            { revisionNumber: 1n, revisionHeight: 42n },
        );
    });

    test("rejects other light client types", () => {
        const wasm = Any.fromPartial({ typeUrl: "/ibc.lightclients.wasm.v1.ClientState" });
        expect(() => latestHeightFromClientState("transfer/channel-8", wasm)).toThrow(
            "Unsupported light client /ibc.lightclients.wasm.v1.ClientState",
        );
    });

    test("rejects a client without a latest height", () => {
        expect(() =>
            latestHeightFromClientState("transfer/channel-8", tendermintClientState(0n)),
        ).toThrow("has no latest height");
    });

    test("rejects a missing client state", () => {
        expect(() => latestHeightFromClientState("transfer/channel-8", undefined)).toThrow(
            "No client state found",
        );
    });
});
