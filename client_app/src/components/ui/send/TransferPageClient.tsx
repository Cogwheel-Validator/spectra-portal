"use client";

import { useCallback, useMemo } from "react";

import type { ClientConfig } from "@/components/modules/tomlTypes";
import HistoryPanel from "@/components/ui/history/historyPanel";
import SendUI from "@/components/ui/send/senderUi";
import TransferTracker from "@/components/ui/tracking/transferTracker";
import ConnectedChains from "@/components/ui/wallet/connectedChains";
import { TaskProvider } from "@/context/taskProvider";
import { TransferProvider, useTransfer } from "@/context/transferContext";
import type { TransactionWithMeta } from "@/hooks/useTransactionHistory";

interface TransferPageClientProps {
    config: ClientConfig;
    initialSendChain?: string;
    initialReceiveChain?: string;
    initialSendToken?: string;
    initialReceiveToken?: string;
    initialAmount?: string;
    pathfinderUrl: string;
}

/**
 * Inner component that uses the transfer context
 */
function TransferPageInner({
    config,
    initialSendChain = "",
    initialReceiveChain = "",
    initialSendToken = "",
    initialReceiveToken = "",
    initialAmount = "",
    pathfinderUrl,
}: TransferPageClientProps) {
    const transfer = useTransfer();
    const { state, reset } = transfer;

    // Determine if we should show the tracking view
    const showTracker = useMemo(() => {
        return (
            state.phase === "preparing" ||
            state.phase === "executing" ||
            state.phase === "tracking" ||
            state.phase === "completed" ||
            state.phase === "failed"
        );
    }, [state.phase]);

    // Handle going back to transfer form
    const handleBackToTransfer = useCallback(() => {
        reset();
    }, [reset]);

    // Handle resuming a transaction from history
    const handleResume = useCallback((transaction: TransactionWithMeta) => {
        // TODO: Implement resume logic
        // This would need to:
        // 1. Load the transaction state from IndexedDB
        // 2. Reconstruct the steps array
        // 3. Set the transfer context state
        // 4. Resume execution from the current step
        console.log("Resume transaction:", transaction);
    }, []);

    // Handle retrying a failed transaction from history
    const handleRetry = useCallback((transaction: TransactionWithMeta) => {
        // TODO: Implement retry logic
        // Similar to resume but specifically for failed transactions
        console.log("Retry transaction:", transaction);
    }, []);

    // Show tracking view when transfer is active
    if (showTracker) {
        return <TransferTracker config={config} onBack={handleBackToTransfer} />;
    }

    // Transfer form on the left; recent transfers and connected chains on the right
    // (stacked below the form on small screens).
    return (
        <div className="w-full max-w-300 mx-auto grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
            <SendUI
                config={config}
                sendChain={initialSendChain}
                receiveChain={initialReceiveChain}
                sendToken={initialSendToken}
                receiveToken={initialReceiveToken}
                amount={initialAmount}
                pathfinderUrl={pathfinderUrl}
            />
            <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
                <HistoryPanel config={config} onResume={handleResume} onRetry={handleRetry} />
                <ConnectedChains chains={config.chains} />
                <a
                    href="https://docs.cogwheel.zone/spectra-portal"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-4 py-4 surface-glow border border-base-content/10 rounded-2xl no-underline hover:border-base-content/25 transition-colors"
                >
                    <span className="flex flex-col gap-0.5">
                        <span className="text-[13.5px] font-semibold text-base-content">
                            New to IBC transfers?
                        </span>
                        <span className="text-xs text-base-content/55">
                            How Smart and Manual routes work →
                        </span>
                    </span>
                </a>
            </aside>
        </div>
    );
}

/**
 * Client component for the transfer page
 * Wraps the inner component with necessary providers
 */
export default function TransferPageClient(props: TransferPageClientProps) {
    return (
        <TransferProvider>
            <TaskProvider>
                <TransferPageInner {...props} />
            </TaskProvider>
        </TransferProvider>
    );
}
