import { AlertCircle, Check, Loader2, RefreshCw } from "lucide-react";
import Image from "next/image";
import type { ClientChain, ClientToken } from "@/components/modules/tomlTypes";
import type { RouteInfo } from "@/hooks/useRouteInfo";
import { applySlippageBps } from "@/lib/utils";
import { type ImpactInfo, PriceImpactPanel } from "./priceImpact";

interface RouteDisplayProps {
    // sender and receiver address are present and the wallet is connected
    addressesPresent: boolean;
    routeLoading: boolean;
    routePending: boolean;
    routeError: string | null;
    routeInfo: RouteInfo | null;
    routeIsStale: boolean;
    quoteAgeSeconds: number | null;
    selectedSendToken: ClientToken | null;
    selectedReceiveToken: ClientToken | null;
    amount: string;
    /** chains the route passes through, source first, destination last */
    path: ClientChain[];
    /** chain id where the swap executes, when the route swaps */
    swapChainId: string | null;
    slippageBps: number;
    impact: ImpactInfo | null;
    acknowledged: boolean;
    onAcknowledge: (v: boolean) => void;
    onRefresh: () => void;
}

function formatToken(baseUnits: string, decimals: number): string {
    const n = Number(baseUnits) / 10 ** decimals;
    return n.toLocaleString(undefined, { maximumFractionDigits: decimals > 6 ? 6 : decimals });
}

function formatRate(r: number): string {
    if (!Number.isFinite(r) || r === 0) return "—";
    return r.toLocaleString(undefined, { maximumSignificantDigits: 5 });
}

const shell = "surface-glow border border-base-content/10 rounded-2xl overflow-hidden";

export default function RouteDisplay({
    addressesPresent,
    routeLoading,
    routePending,
    routeError,
    routeInfo,
    routeIsStale,
    quoteAgeSeconds,
    selectedSendToken,
    selectedReceiveToken,
    amount,
    path,
    swapChainId,
    slippageBps,
    impact,
    acknowledged,
    onAcknowledge,
    onRefresh,
}: RouteDisplayProps) {
    if (
        (routeLoading || routePending) &&
        amount &&
        Number.parseFloat(amount) > 0 &&
        addressesPresent
    ) {
        return (
            <div className={`${shell} px-5 py-4 flex items-center gap-3`}>
                <Loader2 className="size-4 text-primary animate-spin" />
                <span className="text-sm text-base-content/80">Calculating best route…</span>
            </div>
        );
    }

    if (routeError) {
        return (
            <div className="bg-error/10 border border-error/30 rounded-2xl px-5 py-4 flex items-center gap-3">
                <AlertCircle className="size-4 text-error shrink-0" />
                <span className="text-sm text-error">{routeError}</span>
            </div>
        );
    }

    if (!routeInfo || routeLoading || routePending) {
        return null;
    }

    const isSwap = swapChainId !== null;
    const outDecimals = selectedReceiveToken?.decimals ?? 6;
    const expected = formatToken(routeInfo.expectedOutput, outDecimals);
    const minReceived = isSwap
        ? formatToken(applySlippageBps(routeInfo.expectedOutput, slippageBps), outDecimals)
        : null;
    const amountNum = Number.parseFloat(amount);
    const outNum = Number(routeInfo.expectedOutput) / 10 ** outDecimals;
    const rate =
        isSwap && amountNum > 0 && selectedSendToken && selectedReceiveToken
            ? `1 ${selectedSendToken.symbol} ≈ ${formatRate(outNum / amountNum)} ${selectedReceiveToken.symbol}`
            : undefined;

    const tiles: [string, string][] = [
        ["Transactions", String(routeInfo.stepCount)],
        ["Hops", String(Math.max(path.length - 1, 1))],
        [
            isSwap ? "Min. received" : "You receive",
            `${isSwap ? minReceived : expected} ${selectedReceiveToken?.symbol ?? ""}`,
        ],
        ["Quote", quoteAgeSeconds !== null ? `${quoteAgeSeconds}s ago` : "fresh"],
    ];

    return (
        <div className={shell}>
            <div className="flex items-center gap-2.5 px-5 py-3.5 border-b border-base-content/10">
                <span className="text-sm font-semibold">Route</span>
                <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-md border border-primary/30 bg-primary/10 text-primary">
                    {routeInfo.routeType}
                </span>
                <div className="flex-1" />
                {routeIsStale && (
                    <span className="text-xs text-warning">Quote may be outdated</span>
                )}
                <button
                    type="button"
                    onClick={onRefresh}
                    aria-label="Refresh route"
                    className="size-7 rounded-lg border border-base-content/15 text-base-content/70 hover:bg-base-content/5 flex items-center justify-center transition-colors"
                >
                    <RefreshCw className="size-3.5" />
                </button>
            </div>

            {/* chain nodes */}
            <div className="flex items-start px-5 sm:px-7 pt-6 pb-5 overflow-x-auto">
                {path.map((chain, i) => {
                    const isFirst = i === 0;
                    const isLast = i === path.length - 1;
                    const role = isFirst
                        ? "Source"
                        : isLast
                          ? "Destination"
                          : chain.id === swapChainId
                            ? "Swap"
                            : "Via";
                    const token = isFirst
                        ? selectedSendToken?.symbol
                        : isLast
                          ? selectedReceiveToken?.symbol
                          : undefined;
                    return (
                        <div key={chain.id} className="contents">
                            {i > 0 && (
                                <div className="flex-1 min-w-10 flex flex-col items-center gap-1.5 pt-3">
                                    <span className="font-mono text-[10.5px] text-base-content/55">
                                        IBC
                                    </span>
                                    <div className="relative w-full h-0.5 rounded bg-primary/50" />
                                </div>
                            )}
                            <div className="flex flex-col items-center gap-1.5 w-26 shrink-0">
                                <span
                                    className={`size-13 rounded-full border-2 p-0.75 flex ${
                                        isFirst
                                            ? "border-success"
                                            : role === "Swap"
                                              ? "border-primary shadow-[0_0_0_5px_color-mix(in_oklab,var(--color-primary)_14%,transparent)]"
                                              : "border-base-content/20"
                                    }`}
                                >
                                    <Image
                                        src={chain.chain_logo || "/unknown.jpg"}
                                        alt=""
                                        width={42}
                                        height={42}
                                        className="rounded-full"
                                    />
                                </span>
                                <span className="text-[13px] font-semibold text-center">
                                    {chain.name}
                                </span>
                                {token && (
                                    <span className="font-mono text-[11.5px] text-base-content/70 text-center">
                                        {token}
                                    </span>
                                )}
                                <span className="text-[11px] text-base-content/50">{role}</span>
                            </div>
                        </div>
                    );
                })}
            </div>

            <div className="mx-5 mb-4 grid grid-cols-2 sm:grid-cols-4 gap-px bg-base-content/10 border border-base-content/10 rounded-xl overflow-hidden">
                {tiles.map(([k, v]) => (
                    <div
                        key={k}
                        className="bg-base-300 px-3.5 py-2.5 flex flex-col gap-0.5 min-w-0"
                    >
                        <span className="text-[11.5px] text-base-content/55">{k}</span>
                        <span className="font-mono text-[13.5px] font-semibold truncate">{v}</span>
                    </div>
                ))}
            </div>

            {isSwap && impact ? (
                <PriceImpactPanel
                    impact={impact}
                    rate={rate}
                    minReceived={
                        minReceived
                            ? `${minReceived} ${selectedReceiveToken?.symbol ?? ""}`
                            : undefined
                    }
                    acknowledged={acknowledged}
                    onAcknowledge={onAcknowledge}
                />
            ) : (
                <div className="mx-5 mb-4 flex items-center gap-2.5 px-3.5 py-2.5 bg-success/5 border border-success/25 rounded-xl text-[13px]">
                    <Check className="size-3.5 text-success shrink-0" strokeWidth={2.6} />
                    <span>
                        <strong className="font-semibold">No price impact.</strong>{" "}
                        <span className="text-base-content/75">
                            A plain transfer doesn&apos;t touch a pool, so you receive the amount
                            you send.
                        </span>
                    </span>
                </div>
            )}
        </div>
    );
}
