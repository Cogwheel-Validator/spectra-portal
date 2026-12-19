"use client";

import { ChevronDown, ChevronUp, History, Loader2 } from "lucide-react";
import { useCallback, useState } from "react";
import type { ClientConfig } from "@/components/modules/tomlTypes";
import { type TransactionWithMeta, useTransactionHistory } from "@/hooks/useTransactionHistory";
import HistoryItem from "./historyItem";

interface HistoryPanelProps {
    config: ClientConfig;
    onResume?: (transaction: TransactionWithMeta) => void;
    onRetry?: (transaction: TransactionWithMeta) => void;
}

export default function HistoryPanel({ config, onResume, onRetry }: HistoryPanelProps) {
    const [isExpanded, setIsExpanded] = useState(true);
    const { transactions, isLoading, error, resumableCount, refresh } = useTransactionHistory(20);

    const handleToggle = useCallback(() => {
        setIsExpanded((prev) => !prev);
    }, []);

    // Don't render if no transactions
    if (!isLoading && transactions.length === 0) {
        return null;
    }

    const hasActionableItems = transactions.some((tx) => tx.isResumable || tx.isRetryable);

    return (
        <div className="surface-glow rounded-2xl border border-base-content/10 overflow-hidden">
            {/* Header / Toggle Button */}
            <button
                type="button"
                onClick={handleToggle}
                className="w-full flex items-center justify-between px-4.5 py-3.5 hover:bg-base-content/10 transition-colors"
            >
                <div className="flex items-center gap-3">
                    <History className="w-5 h-5 text-base-content/60" />
                    <span className="font-medium text-base-content">Recent Transfers</span>

                    {/* Badge for resumable/actionable items */}
                    {!isLoading && (
                        <>
                            <span className="text-sm text-base-content/60">
                                ({transactions.length})
                            </span>
                            {resumableCount > 0 && (
                                <span className="px-2 py-0.5 text-xs font-medium bg-warning/20 text-warning rounded-full">
                                    {resumableCount} resumable
                                </span>
                            )}
                        </>
                    )}

                    {isLoading && <Loader2 className="w-4 h-4 text-base-content/60 animate-spin" />}
                </div>

                <div className="flex items-center gap-2">
                    {hasActionableItems && !isExpanded && (
                        <span className="text-xs text-warning">Action needed</span>
                    )}
                    {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-base-content/60" />
                    ) : (
                        <ChevronDown className="w-5 h-5 text-base-content/60" />
                    )}
                </div>
            </button>

            {/* Expandable Content */}
            {isExpanded && (
                <div className="border-t border-base-content/15">
                    {isLoading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="w-6 h-6 text-base-content/60 animate-spin" />
                        </div>
                    ) : error ? (
                        <div className="px-4.5 py-4 text-center">
                            <p className="text-error text-sm">{error}</p>
                            <button
                                type="button"
                                onClick={refresh}
                                className="mt-2 text-xs text-accent hover:text-accent"
                            >
                                Try again
                            </button>
                        </div>
                    ) : transactions.length === 0 ? (
                        <div className="px-4.5 py-8 text-center">
                            <p className="text-base-content/60 text-sm">No recent transfers</p>
                        </div>
                    ) : (
                        <div className="max-h-112 overflow-y-auto">
                            {transactions.map((tx) => (
                                <HistoryItem
                                    key={tx.id}
                                    transaction={tx}
                                    config={config}
                                    onResume={onResume}
                                    onRetry={onRetry}
                                />
                            ))}
                        </div>
                    )}

                    {/* Footer with refresh button */}
                    {!isLoading && transactions.length > 0 && (
                        <div className="px-4.5 py-2.5 border-t border-base-content/15 flex justify-end">
                            <button
                                type="button"
                                onClick={refresh}
                                className="text-xs text-base-content/60 hover:text-base-content transition-colors"
                            >
                                Refresh
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
