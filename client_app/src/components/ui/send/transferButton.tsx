import { ArrowRight, Loader2 } from "lucide-react";
import type { ClientChain } from "@/components/modules/tomlTypes";
import type { TransferMode } from "@/context/transferContext";

interface TransferButtonProps {
    canSubmit: boolean;
    isPending: boolean;
    isRefreshing: boolean;
    isWalletReady: { ready: boolean; missingChains: ClientChain[]; multiHop: boolean };
    pathfinderSuccess: boolean;
    routeLoading: boolean;
    routePending: boolean;
    routeIsStale: boolean;
    mode: TransferMode;
    /** high price impact: styles the button as a warning */
    highImpact?: boolean;
    /** when set, submission is blocked and this text is shown (e.g. an unconfirmed confirmation) */
    blockReason?: string | null;
    onSubmit: () => void;
}

export default function TransferButton({
    canSubmit,
    isPending,
    isRefreshing,
    isWalletReady,
    pathfinderSuccess,
    routeLoading,
    routePending,
    routeIsStale,
    mode,
    highImpact = false,
    blockReason = null,
    onSubmit,
}: TransferButtonProps) {
    const getButtonText = () => {
        if (!isWalletReady.ready) {
            const nMissing = isWalletReady.missingChains.length;
            if (nMissing === 1) {
                return `Connect wallet to ${isWalletReady.missingChains[0].name}`;
            } else if (nMissing === 2 && !isWalletReady.multiHop) {
                return "Connect wallet to both chains";
            } else if (nMissing >= 1 && isWalletReady.multiHop) {
                return "Connect wallet to additional chains";
            }
        }
        if (!pathfinderSuccess) {
            return "Enter transfer details";
        }
        if (routeLoading || routePending) {
            return (
                <>
                    <Loader2 className="size-5 animate-spin" />
                    Computing…
                </>
            );
        }
        if (isRefreshing) {
            return (
                <>
                    <Loader2 className="size-5 animate-spin" />
                    Refreshing quote…
                </>
            );
        }
        if (blockReason) {
            return blockReason;
        }
        return (
            <>
                {highImpact
                    ? "Transfer anyway"
                    : mode === "smart"
                      ? "Smart transfer"
                      : "Manual transfer"}
                {routeIsStale && <span className="text-xs opacity-75">(will refresh)</span>}
                <ArrowRight className="size-5" />
            </>
        );
    };

    const enabled = canSubmit && !isRefreshing && !blockReason;

    return (
        <button
            type="button"
            onClick={onSubmit}
            disabled={!enabled || isPending}
            className={`w-full h-13 rounded-xl font-semibold text-base transition-all duration-200 flex items-center justify-center gap-2.5
                ${
                    enabled
                        ? highImpact
                            ? "bg-error text-error-content hover:opacity-90 shadow-lg shadow-error/20"
                            : "bg-linear-to-r from-primary to-amber-400 text-primary-content hover:brightness-105 shadow-lg shadow-primary/30"
                        : "bg-base-content/10 text-base-content/50 cursor-not-allowed"
                }`}
        >
            {getButtonText()}
        </button>
    );
}
