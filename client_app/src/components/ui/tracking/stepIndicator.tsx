"use client";

import { Check, ExternalLink, X } from "lucide-react";
import { motion } from "motion/react";
import CopyButton from "@/components/ui/common/copyButton";
import type { TransferStep } from "@/context/transferContext";

interface StepIndicatorProps {
    step: TransferStep;
    index: number;
    isActive: boolean;
    isLast: boolean;
    explorerUrl?: string | null;
}

const TYPE_LABEL: Record<string, string> = {
    ibc_transfer: "IBC transfer",
    "multi-hop": "Multi-hop",
    "multi-hop + swap": "Multi-hop + swap",
    swap: "DEX swap",
    send: "Send to recipient",
    "wasm-execution": "Smart contract",
};

const STATUS_TEXT: Record<string, string> = {
    pending: "Waiting",
    signing: "Waiting for your signature…",
    broadcasting: "Broadcasting…",
    confirming: "Confirming on chain…",
    completed: "Completed",
    failed: "Failed",
};

export default function StepIndicator({ step, index, isActive, explorerUrl }: StepIndicatorProps) {
    const working =
        step.status === "signing" || step.status === "broadcasting" || step.status === "confirming";

    return (
        <motion.div
            layout
            className={`flex gap-3.5 px-5 py-4 border-b border-base-content/5 last:border-b-0 transition-colors ${
                isActive && step.status !== "completed" ? "bg-primary/5" : ""
            }`}
        >
            <span className="size-6 shrink-0 flex items-center justify-center mt-0.5">
                {step.status === "completed" ? (
                    <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 400, damping: 18 }}
                        className="size-5.5 rounded-full bg-success flex items-center justify-center"
                    >
                        <Check className="size-3 text-success-content" strokeWidth={3.6} />
                    </motion.span>
                ) : step.status === "failed" ? (
                    <span className="size-5.5 rounded-full bg-error flex items-center justify-center">
                        <X className="size-3 text-error-content" strokeWidth={3.6} />
                    </span>
                ) : working ? (
                    <span className="size-4.5 rounded-full border-[3px] border-base-content/15 border-t-primary animate-spin" />
                ) : (
                    <span
                        className={`size-4 rounded-full border-2 ${isActive ? "border-primary" : "border-base-content/20"}`}
                    />
                )}
            </span>

            <div className="flex-1 min-w-0 flex flex-col gap-1">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-base-content/60">
                        Step {index + 1}
                    </span>
                    <span className="text-[11px] px-1.5 rounded border border-base-content/15 bg-base-content/5 text-base-content/65">
                        {TYPE_LABEL[step.type] ?? step.type}
                    </span>
                </div>
                <span className="font-mono text-[13.5px] font-semibold wrap-break-word">
                    {step.fromChain} → {step.toChain}
                </span>
                <span
                    className={`text-xs ${
                        step.status === "failed"
                            ? "text-error"
                            : step.status === "completed"
                              ? "text-success"
                              : working
                                ? "text-primary"
                                : "text-base-content/55"
                    }`}
                >
                    {STATUS_TEXT[step.status] ?? step.status}
                </span>

                {step.txHash && (
                    <div className="flex items-center gap-1 font-mono text-[11.5px] text-base-content/55 min-w-0">
                        <span className="truncate">
                            Tx {step.txHash.slice(0, 10)}…{step.txHash.slice(-6)}
                        </span>
                        <CopyButton value={step.txHash} label="Copy transaction hash" />
                        {explorerUrl && (
                            <a
                                href={explorerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-1 inline-flex items-center gap-1 font-sans text-xs font-semibold text-primary no-underline hover:underline"
                            >
                                View <ExternalLink className="size-3" />
                            </a>
                        )}
                    </div>
                )}

                {step.status === "failed" && step.error && (
                    <p className="text-xs text-error wrap-break-word">{step.error}</p>
                )}
            </div>
        </motion.div>
    );
}
