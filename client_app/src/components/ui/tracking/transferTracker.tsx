"use client";

import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Loader2,
    RotateCcw,
    Settings2,
    XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClientConfig } from "@/components/modules/tomlTypes";
import { useTaskProvider } from "@/context/taskProvider";
import { useTransfer } from "@/context/transferContext";
import { buildExplorerTxUrl, formatSlippageErrorMessage, parseSlippageError } from "@/lib/utils";
import ChainProgress from "./chainProgress";
import StepIndicator from "./stepIndicator";

interface TransferTrackerProps {
    config: ClientConfig;
    onBack: () => void;
}

export default function TransferTracker({ config, onBack }: TransferTrackerProps) {
    const transfer = useTransfer();
    const taskProvider = useTaskProvider();

    const { state } = transfer;
    const {
        phase,
        mode,
        steps,
        currentStepIndex,
        chainPath,
        error,
        pathfinderResponse,
        fromChainId,
        toChainId,
        amount,
        fromToken,
        multiHopProgress,
        multiHopTotalChains,
    } = state;

    // Calculate current chain index based on step progress (or multi-hop percentage when tracking)
    const currentChainIndex = useMemo(() => {
        if (phase === "completed") return chainPath.length - 1;
        if (steps.length === 0) return 0;

        // Multi-hop tracking: derive from percentage (e.g. 50% of 4 chains → index 2)
        if (multiHopProgress != null && multiHopTotalChains != null && multiHopTotalChains > 0) {
            const completed = Math.round((multiHopProgress / 100) * multiHopTotalChains);
            return Math.min(completed, chainPath.length - 1);
        }

        // Step-based: which chain we're at from completed steps
        const completedSteps = steps.filter((s) => s.status === "completed").length;
        return Math.min(completedSteps, chainPath.length - 1);
    }, [phase, steps, chainPath, multiHopProgress, multiHopTotalChains]);

    // Get explorer URL for a chain
    const getExplorerUrl = useCallback(
        (chainId: string, txHash?: string) => {
            const chain = config.chains.find((c) => c.id === chainId);
            if (!chain) return null;

            if (txHash) {
                return buildExplorerTxUrl(
                    chain.explorer_details.base_url,
                    chain.explorer_details.transaction_path,
                    txHash,
                );
            }
            return chain.explorer_details.base_url;
        },
        [config],
    );

    // Start execution when in preparing phase
    useEffect(() => {
        if (phase === "preparing" && pathfinderResponse?.success) {
            taskProvider.executeTransfer(pathfinderResponse, mode, config);
        }
    }, [phase, pathfinderResponse, mode, config, taskProvider]);

    // Get phase status for visualization
    const visualStatus = useMemo(() => {
        switch (phase) {
            case "preparing":
            case "executing":
            case "tracking":
                return "executing";
            case "completed":
                return "completed";
            case "failed":
                return "failed";
            default:
                return "pending";
        }
    }, [phase]);

    // Handle retry
    const handleRetry = useCallback(() => {
        if (currentStepIndex < steps.length) {
            taskProvider.retryStep(currentStepIndex, config);
        }
    }, [currentStepIndex, steps.length, config, taskProvider]);

    // Check if current step is retryable
    const canRetry = useMemo(() => {
        if (phase !== "failed") return false;
        const currentStep = steps[currentStepIndex];
        return currentStep?.status === "failed";
    }, [phase, steps, currentStepIndex]);

    // Can go back only if completed or failed
    const canGoBack = phase === "completed" || phase === "failed";

    // Get from/to chain data
    const fromChain = config.chains.find((c) => c.id === fromChainId);
    const toChain = config.chains.find((c) => c.id === toChainId);

    // Handle adjusting slippage for retry
    const [_suggestedSlippage, setSuggestedSlippage] = useState<number | null>(null);

    const handleAdjustSlippage = useCallback(
        (newSlippageBps: number) => {
            setSuggestedSlippage(newSlippageBps);
            transfer.setSlippage(newSlippageBps);
        },
        [transfer],
    );

    // Elapsed timer while the transfer is running
    const [elapsed, setElapsed] = useState(0);
    useEffect(() => {
        if (canGoBack) return;
        const id = setInterval(() => setElapsed((e) => e + 1), 1000);
        return () => clearInterval(id);
    }, [canGoBack]);
    const elapsedLabel = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

    const completedSteps = steps.filter((s) => s.status === "completed").length;
    const progressLabel =
        multiHopProgress != null && multiHopTotalChains != null
            ? `${Math.round((multiHopProgress / 100) * multiHopTotalChains)}/${multiHopTotalChains} chains`
            : `${completedSteps}/${steps.length} steps`;

    const tiles: [string, string][] = [
        ["Amount", `${amount} ${fromToken?.symbol ?? ""}`.trim()],
        ["Mode", mode === "smart" ? "Smart" : "Manual"],
        ["Progress", progressLabel],
        [canGoBack ? "Total time" : "Elapsed", elapsedLabel],
    ];

    const card = "surface-glow border border-base-content/10 rounded-2xl";

    return (
        <div className="max-w-3xl mx-auto flex flex-col gap-4">
            {/* Header */}
            <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col gap-1"
            >
                <h1 className="text-2xl lg:text-2xl font-semibold leading-tight">
                    {phase === "completed"
                        ? "Transfer complete"
                        : phase === "failed"
                          ? "Transfer failed"
                          : "Transfer in progress"}
                </h1>
                <span className="text-sm text-base-content/55">
                    {fromChain?.name || fromChainId} → {toChain?.name || toChainId}
                    {phase !== "completed" && phase !== "failed"
                        ? ". Keep this tab open until every hop lands."
                        : ""}
                </span>
            </motion.div>

            {/* Route: nodes + a line that fills while funds are in flight */}
            <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
                className={`${card} overflow-hidden`}
            >
                <div className="px-5 sm:px-7 pt-6 pb-5 overflow-x-auto">
                    <ChainProgress
                        chainPath={chainPath}
                        currentChainIndex={currentChainIndex}
                        config={config}
                        status={visualStatus}
                        progressPercent={multiHopProgress}
                        progressTotalChains={multiHopTotalChains}
                    />
                </div>
                <div className="mx-5 mb-5 grid grid-cols-2 sm:grid-cols-4 gap-px bg-base-content/10 border border-base-content/10 rounded-xl overflow-hidden">
                    {tiles.map(([k, v]) => (
                        <div
                            key={k}
                            className="bg-base-300 px-3.5 py-2.5 flex flex-col gap-0.5 min-w-0"
                        >
                            <span className="text-xs text-base-content/55">{k}</span>
                            <span className="font-mono text-sm font-semibold truncate">{v}</span>
                        </div>
                    ))}
                </div>
            </motion.div>

            {/* Steps */}
            <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className={`${card} overflow-hidden`}
            >
                <div className="px-5 py-3.5 border-b border-base-content/10 text-sm font-semibold">
                    Steps
                </div>
                {steps.map((step, index) => (
                    <StepIndicator
                        key={step.id}
                        step={step}
                        index={index}
                        isActive={index === currentStepIndex}
                        isLast={index === steps.length - 1}
                        explorerUrl={
                            step.txHash ? getExplorerUrl(step.fromChain, step.txHash) : null
                        }
                    />
                ))}
            </motion.div>

            {error && (
                <ErrorDisplay
                    error={error}
                    toToken={state.toToken}
                    onAdjustSlippage={handleAdjustSlippage}
                />
            )}

            {phase === "completed" && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex items-center gap-3.5 px-5 py-4.5 bg-success/5 border border-success/35 rounded-2xl"
                >
                    <span className="size-8 rounded-full bg-success flex items-center justify-center">
                        <CheckCircle2 className="size-4 text-success-content" />
                    </span>
                    <span className="flex-1 flex flex-col gap-0.5">
                        <span className="font-semibold">Your assets have landed.</span>
                        <span className="text-[13.5px] text-base-content/65">
                            Delivered to {toChain?.name || toChainId}.
                        </span>
                    </span>
                    <button
                        type="button"
                        onClick={onBack}
                        className="h-10.5 px-4.5 rounded-[9px] bg-primary text-primary-content text-sm font-semibold hover:opacity-90 transition-opacity"
                    >
                        New transfer
                    </button>
                </motion.div>
            )}

            {(canRetry || (phase === "failed" && canGoBack)) && (
                <div className="flex flex-wrap gap-3">
                    {canRetry && (
                        <button
                            type="button"
                            onClick={handleRetry}
                            disabled={taskProvider.isExecuting}
                            className="flex items-center gap-2 h-11 px-5 bg-warning/15 text-warning rounded-xl font-semibold hover:bg-warning/25 transition-colors disabled:opacity-50"
                        >
                            {taskProvider.isExecuting ? (
                                <Loader2 className="size-4 animate-spin" />
                            ) : (
                                <RotateCcw className="size-4" />
                            )}
                            Retry failed step
                        </button>
                    )}
                    {phase === "failed" && (
                        <button
                            type="button"
                            onClick={onBack}
                            className="flex items-center gap-2 h-11 px-5 border border-base-content/20 rounded-xl font-semibold hover:bg-base-content/5 transition-colors"
                        >
                            <ArrowLeft className="size-4" />
                            Back to transfer
                        </button>
                    )}
                </div>
            )}

            {!canGoBack && (
                <div className="flex items-center justify-center gap-2 text-sm text-base-content/60">
                    <Loader2 className="size-4 animate-spin" />
                    Processing transfer…
                </div>
            )}
        </div>
    );
}

// ============================================================================
// Error Display Component
// ============================================================================

interface ErrorDisplayProps {
    error: string;
    toToken: { symbol: string; decimals: number } | null;
    onAdjustSlippage: (newSlippageBps: number) => void;
}

function ErrorDisplay({ error, toToken, onAdjustSlippage }: ErrorDisplayProps) {
    const slippageInfo = useMemo(() => parseSlippageError(error), [error]);
    const [slippageApplied, setSlippageApplied] = useState(false);

    // Format the error message
    const formattedMessage = useMemo(() => {
        if (slippageInfo.isSlippageError) {
            return formatSlippageErrorMessage(
                slippageInfo,
                toToken?.symbol,
                toToken?.decimals ?? 6,
            );
        }
        return error;
    }, [slippageInfo, error, toToken]);

    const handleApplySuggestedSlippage = () => {
        if (slippageInfo.suggestedSlippageBps) {
            onAdjustSlippage(slippageInfo.suggestedSlippageBps);
            setSlippageApplied(true);
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`rounded-xl p-6 border ${
                slippageInfo.isSlippageError
                    ? "bg-warning/10 border-warning/30"
                    : "bg-error/10 border-error/30"
            }`}
        >
            <div className="flex items-start gap-3">
                {slippageInfo.isSlippageError ? (
                    <AlertTriangle className="w-6 h-6 text-warning shrink-0 mt-0.5" />
                ) : (
                    <XCircle className="w-6 h-6 text-error shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                    <h4
                        className={`font-semibold ${
                            slippageInfo.isSlippageError ? "text-warning" : "text-error"
                        }`}
                    >
                        {slippageInfo.isSlippageError ? "Price Moved Too Much" : "Error Occurred"}
                    </h4>
                    <p
                        className={`text-sm mt-1 ${
                            slippageInfo.isSlippageError ? "text-warning" : "text-error"
                        }`}
                    >
                        {formattedMessage}
                    </p>

                    {/* Slippage adjustment suggestion */}
                    {slippageInfo.isSlippageError && slippageInfo.suggestedSlippageBps && (
                        <div className="mt-4 p-3 bg-base-100 rounded-lg border border-base-content/15">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Settings2 className="w-4 h-4 text-warning" />
                                    <span className="text-sm text-base-content/80">
                                        Suggested slippage:{" "}
                                        <span className="font-medium text-warning">
                                            {(slippageInfo.suggestedSlippageBps / 100).toFixed(1)}%
                                        </span>
                                    </span>
                                </div>
                                {!slippageApplied ? (
                                    <button
                                        type="button"
                                        onClick={handleApplySuggestedSlippage}
                                        className="px-3 py-1 text-xs font-medium bg-warning/20 text-warning rounded hover:bg-warning/30 transition-colors"
                                    >
                                        Apply & Retry
                                    </button>
                                ) : (
                                    <span className="text-xs text-success flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3" />
                                        Applied
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-base-content/60 mt-2">
                                Click &quot;Apply & Retry&quot; then use the &quot;Retry Failed
                                Step&quot; button below to try again with higher slippage tolerance.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Show raw error for debugging in non-slippage cases */}
            {!slippageInfo.isSlippageError && error !== formattedMessage && (
                <details className="mt-3">
                    <summary className="text-xs text-base-content/50 cursor-pointer hover:text-base-content/60">
                        Technical details
                    </summary>
                    <pre className="mt-2 text-xs text-base-content/50 overflow-x-auto whitespace-pre-wrap break-all">
                        {error}
                    </pre>
                </details>
            )}
        </motion.div>
    );
}
