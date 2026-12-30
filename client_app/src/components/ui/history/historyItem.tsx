"use client";

import { AlertTriangle, ArrowRight, Play, RotateCcw } from "lucide-react";
import Image from "next/image";
import { Fragment } from "react";
import type { ClientConfig } from "@/components/modules/tomlTypes";
import type { TransactionWithMeta } from "@/hooks/useTransactionHistory";

interface HistoryItemProps {
    transaction: TransactionWithMeta;
    config: ClientConfig;
    onResume?: (transaction: TransactionWithMeta) => void;
    onRetry?: (transaction: TransactionWithMeta) => void;
}

export default function HistoryItem({ transaction, config, onResume, onRetry }: HistoryItemProps) {
    const fromChain = config.chains.find((c) => c.id === transaction.fromChainId);
    const toChain = config.chains.find((c) => c.id === transaction.toChainId);

    // Get token info
    const fromToken = fromChain
        ? [...fromChain.native_tokens, ...fromChain.ibc_tokens].find(
              (t) => t.denom === transaction.tokenIn,
          )
        : null;

    let toToken = null;
    if (transaction.swapInvolved) {
        toToken = toChain
            ? [...toChain.native_tokens, ...toChain.ibc_tokens].find(
                  (t) => t.denom === transaction.tokenOut,
              )
            : null;
    }

    const status = {
        success: { label: "Completed", dot: "bg-success", text: "text-success" },
        failed: { label: "Failed", dot: "bg-error", text: "text-error" },
        "in-progress": {
            label: "In progress",
            dot: "bg-warning animate-pulse",
            text: "text-warning",
        },
        canceled: { label: "Canceled", dot: "bg-base-content/40", text: "text-base-content/60" },
    }[transaction.status];

    const formatAmount = (amount: string, decimals: number = 6) => {
        const num = Number.parseFloat(amount) / 10 ** decimals;
        if (num < 0.0001) return "<0.0001";
        return num.toLocaleString(undefined, { maximumFractionDigits: 4 });
    };

    // keys include the position: a route may revisit a chain
    const hops = [
        { id: transaction.fromChainId, chain: fromChain },
        ...(transaction.trajectory ?? []).map((id) => ({
            id,
            chain: config.chains.find((c) => c.id === id),
        })),
        { id: transaction.toChainId, chain: toChain },
    ].map((hop, n) => ({ ...hop, key: `${hop.id}-${n}` }));

    return (
        <div className="px-4.5 py-3.5 border-b border-base-content/5 last:border-b-0 flex flex-col gap-2">
            {/* Route + amount */}
            <div className="flex items-center gap-1.5 min-w-0">
                {hops.map((hop, i) => (
                    <Fragment key={hop.key}>
                        {i > 0 && <ArrowRight className="size-3 text-base-content/40 shrink-0" />}
                        <Image
                            src={hop.chain?.chain_logo || "/unknown.jpg"}
                            alt={hop.chain?.name || hop.id}
                            title={hop.chain?.name || hop.id}
                            width={20}
                            height={20}
                            className="rounded-full shrink-0"
                        />
                        {(i === 0 || i === hops.length - 1) && (
                            <span className="text-xs font-medium truncate">
                                {hop.chain?.name || hop.id}
                            </span>
                        )}
                    </Fragment>
                ))}
            </div>
            <div className="flex items-baseline gap-1.5 font-mono text-xs flex-wrap">
                <span className="font-semibold">
                    {formatAmount(transaction.amountIn, fromToken?.decimals)}
                </span>
                <span className="text-base-content/60">{fromToken?.symbol || "???"}</span>
                {transaction.swapInvolved && (
                    <>
                        <ArrowRight className="size-3 text-base-content/40 self-center" />
                        <span className="font-semibold">
                            {formatAmount(transaction.amountOut, toToken?.decimals)}
                        </span>
                        <span className="text-base-content/60">{toToken?.symbol || "???"}</span>
                    </>
                )}
            </div>

            {/* Status line */}
            <div className="flex items-center gap-2 flex-wrap">
                <span
                    className={`flex items-center gap-1.5 text-[11.5px] font-medium ${status.text}`}
                >
                    <span className={`size-1.5 rounded-full ${status.dot}`} />
                    {status.label}
                </span>
                <span className="text-[11px] px-1.5 rounded border border-base-content/15 bg-base-content/5 text-base-content/65">
                    {transaction.typeOfTransfer === "smart" ? "Smart" : "Manual"}
                </span>
                {transaction.status === "in-progress" && (
                    <span className="text-[11px] text-base-content/55">
                        Step {transaction.currentStep}/{transaction.totalSteps}
                    </span>
                )}
                <div className="flex-1" />
                <span className="text-[11.5px] text-base-content/55">
                    {transaction.formattedAge}
                </span>
            </div>

            {(transaction.isResumable && onResume) || (transaction.isRetryable && onRetry) ? (
                <div className="flex gap-2">
                    {transaction.isResumable && onResume && (
                        <button
                            type="button"
                            onClick={() => onResume(transaction)}
                            className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-warning bg-warning/10 rounded-md hover:bg-warning/20 transition-colors"
                        >
                            <Play className="size-3" /> Resume
                        </button>
                    )}
                    {transaction.isRetryable && onRetry && (
                        <button
                            type="button"
                            onClick={() => onRetry(transaction)}
                            className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-error bg-error/10 rounded-md hover:bg-error/20 transition-colors"
                        >
                            <RotateCcw className="size-3" /> Retry
                        </button>
                    )}
                </div>
            ) : null}

            {transaction.status === "failed" && transaction.error && (
                <p className="text-xs text-error flex items-start gap-1.5">
                    <AlertTriangle className="size-3 mt-0.5 shrink-0" />
                    <span className="line-clamp-2 wrap-break-words">{transaction.error}</span>
                </p>
            )}
        </div>
    );
}
