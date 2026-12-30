"use client";

import { ArrowDownUp } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ClientChain, ClientConfig, ClientToken } from "@/components/modules/tomlTypes";
import FromSection from "@/components/ui/send/fromSection";
import { getResponseImpact, HIGH_IMPACT_PCT } from "@/components/ui/send/priceImpact";
import RouteDisplay from "@/components/ui/send/routeDisplay";
import ToSection from "@/components/ui/send/toSection";
import TransferButton from "@/components/ui/send/transferButton";
import TransferModeToggle from "@/components/ui/send/transferModeToggle";
import WalletConnect from "@/components/ui/wallet/walletConnect";
import { endsWithWalletSwap, useTransfer } from "@/context/transferContext";
import { useWallet } from "@/context/walletContext";
import { useBalanceValidation } from "@/hooks/useBalanceValidation";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import { usePathfinderQuery } from "@/hooks/usePathfinderQuery";
import { useRouteInfo } from "@/hooks/useRouteInfo";
import { useTransferFormState } from "@/hooks/useTransferFormState";
import { validateRecipientAddress } from "@/lib/address";
import { spendableBalance } from "@/lib/fees";
import {
    type ChainAddress,
    ResponseCode,
} from "@/lib/generated/pathfinder/v2beta/pathfinder_v2beta_find_path_pb";
import { humanToBaseUnits } from "@/lib/utils";

interface SendUIProps {
    config: ClientConfig;
    sendChain?: string;
    receiveChain?: string;
    sendToken?: string;
    receiveToken?: string;
    amount?: string;
    pathfinderUrl: string;
}

export default function SendUI({
    config,
    sendChain: initialSendChain = "",
    receiveChain: initialReceiveChain = "",
    sendToken: initialSendToken = "",
    receiveToken: initialReceiveToken = "",
    amount: initialAmount = "",
    pathfinderUrl,
}: SendUIProps) {
    const { isConnectedToChain, getAddress } = useWallet();
    const transfer = useTransfer();

    // Form state management
    const {
        sendChain,
        receiveChain,
        sendToken,
        receiveToken,
        amount,
        mode,
        isPending,
        setMode,
        handleSendChainChange,
        handleReceiveChainChange,
        handleSendTokenChange,
        handleReceiveTokenChange,
        handleAmountChange,
        handleFlip,
    } = useTransferFormState({
        initialSendChain,
        initialReceiveChain,
        initialSendToken,
        initialReceiveToken,
        initialAmount,
    });

    // Helper functions
    const getChainById = useCallback(
        (chainId: string): ClientChain | undefined => {
            return config.chains.find((chain) => chain.id === chainId);
        },
        [config],
    );

    const getTokensForChain = useCallback(
        (chainId: string): ClientToken[] => {
            const chain = getChainById(chainId);
            if (!chain) return [];
            return [...chain.native_tokens, ...chain.ibc_tokens];
        },
        [getChainById],
    );

    const getConnectedChains = useCallback(
        (chainId: string): ClientChain[] => {
            const chain = getChainById(chainId);
            if (!chain) return [];
            return chain.connected_chains
                .map((cc) => getChainById(cc.id))
                .filter((c): c is ClientChain => c !== undefined);
        },
        [getChainById],
    );

    // Derived data
    const sendChainData = useMemo(() => getChainById(sendChain), [sendChain, getChainById]);
    const receiveChainData = useMemo(
        () => getChainById(receiveChain),
        [receiveChain, getChainById],
    );

    // Find broker chains (DEX chains like Osmosis that can swap and route)
    const brokerChains = useMemo(() => {
        return config.chains.filter((c) => c.is_dex);
    }, [config.chains]);

    // Get all chains reachable from source chain (directly or via broker)
    const availableReceiveChains = useMemo(() => {
        if (!sendChain) return [];

        const directlyConnected = getConnectedChains(sendChain);
        const directIds = new Set(directlyConnected.map((c) => c.id));

        // Add chains reachable via broker chains
        const viaBroker: ClientChain[] = [];
        for (const broker of brokerChains) {
            const sourceChain = getChainById(sendChain);
            const canReachBroker = sourceChain?.connected_chains.some((cc) => cc.id === broker.id);

            if (canReachBroker || sendChain === broker.id) {
                for (const connected of broker.connected_chains) {
                    if (!directIds.has(connected.id) && connected.id !== sendChain) {
                        const chain = getChainById(connected.id);
                        if (chain && !viaBroker.some((c) => c.id === chain.id)) {
                            viaBroker.push(chain);
                        }
                    }
                }
            }
        }

        return [...directlyConnected, ...viaBroker];
    }, [sendChain, getConnectedChains, brokerChains, getChainById]);

    // Base tokens available on chains (without balance sorting)
    const baseSendTokens = useMemo(() => {
        return getTokensForChain(sendChain);
    }, [sendChain, getTokensForChain]);

    const availableReceiveTokens = useMemo(() => {
        return getTokensForChain(receiveChain);
    }, [receiveChain, getTokensForChain]);

    // Wallet addresses
    const senderAddress = useMemo(() => getAddress(sendChain) ?? "", [sendChain, getAddress]);
    const walletReceiver = useMemo(
        () => getAddress(receiveChain) ?? "",
        [receiveChain, getAddress],
    );

    // Optional custom recipient. Sending anywhere but your own wallet needs an explicit
    // "I trust this address" confirmation (IBC transfers to exchanges can lose funds).
    const [recipientEditing, setRecipientEditing] = useState(false);
    const [recipientOverride, setRecipientOverride] = useState("");
    const [trustAckFor, setTrustAckFor] = useState("");
    const overrideTrim = recipientOverride.trim();
    const overrideError = useMemo(
        () =>
            overrideTrim && receiveChainData
                ? validateRecipientAddress(overrideTrim, receiveChainData.bech32_prefix)
                : null,
        [overrideTrim, receiveChainData],
    );
    const overrideActive =
        overrideTrim !== "" && overrideError === null && overrideTrim !== walletReceiver;
    const receiverAddress = overrideActive ? overrideTrim : walletReceiver;
    const trustAcked = !overrideActive || trustAckFor === overrideTrim;

    // A custom recipient belongs to one destination chain
    // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the chain changes
    useEffect(() => {
        setRecipientOverride("");
        setRecipientEditing(false);
    }, [receiveChain]);

    // Balance validation hook - get sender balance for sorting tokens
    const { senderBalance } = useBalanceValidation(sendChain, senderAddress, null, amount);

    // All tokens available on source chain, sorted by user's balance
    const availableSendTokens = useMemo(() => {
        if (senderBalance?.balances) {
            const balanceMap = new Map(
                senderBalance.balances.map((b: { denom: string; amount: string }) => [
                    b.denom,
                    BigInt(b.amount),
                ]),
            );

            return [...baseSendTokens].sort((a, b) => {
                const balanceA = balanceMap.get(a.denom) ?? BigInt(0);
                const balanceB = balanceMap.get(b.denom) ?? BigInt(0);
                if (balanceB > balanceA) return 1;
                if (balanceB < balanceA) return -1;
                return 0;
            });
        }

        return baseSendTokens;
    }, [baseSendTokens, senderBalance]);

    const selectedSendToken = useMemo(
        () => availableSendTokens.find((t) => t.denom === sendToken) ?? null,
        [availableSendTokens, sendToken],
    );

    const selectedReceiveToken = useMemo(
        () => availableReceiveTokens.find((t) => t.denom === receiveToken) ?? null,
        [availableReceiveTokens, receiveToken],
    );

    // Recompute balance validation with selected token
    const {
        tokenBalance: finalTokenBalance,
        formattedBalance: finalFormattedBalance,
        insufficientBalance: finalInsufficientBalance,
        balanceLoading: finalBalanceLoading,
    } = useBalanceValidation(sendChain, senderAddress, selectedSendToken, amount);

    // Convert amount to base units (with decimals) for pathfinder
    const amountInBaseUnits = useMemo(() => {
        return humanToBaseUnits(amount, selectedSendToken?.decimals ?? 6);
    }, [amount, selectedSendToken]);

    const slippageBps = transfer.state.slippageBps;

    // Chain IDs that need a wallet address, per the v2beta FindPath discovery
    // response. `transfer.state.pathfinderResponse` holds the previous
    // render's quote (synced below), which is what lets us know which
    // chains are required before issuing this render's request - reading
    // this render's own query result here would be a temporal-dead-zone
    // problem, since that result depends on the params we're building now.
    // The pathfinder rejects any non-empty address list that misses a chain
    // the route needs, so until pathfinder
    // response has told us the full set we must send an empty list to
    // discover it - never just the two endpoints.
    const discoveredChainIds = transfer.state.pathfinderResponse?.requiredChains;
    const requiredChainIds = useMemo(
        () => (discoveredChainIds && discoveredChainIds.length > 0 ? discoveredChainIds : []),
        [discoveredChainIds],
    );

    // Once every required chain has a connected wallet address, build the
    // real ChainAddress list for an executable route. Until then this stays
    // empty, which keeps the pathfinder query in read-only discovery mode.
    const chainAddresses = useMemo((): ChainAddress[] => {
        if (requiredChainIds.length === 0) return [];
        const addresses: ChainAddress[] = [];
        for (const chainId of requiredChainIds) {
            const address =
                chainId === receiveChain && overrideActive ? overrideTrim : getAddress(chainId);
            if (!address) return [];
            addresses.push({ chainId, address } as ChainAddress);
        }
        return addresses;
    }, [requiredChainIds, getAddress, receiveChain, overrideActive, overrideTrim]);

    const addressesPresent = chainAddresses.length > 0;

    // Base parameters for pathfinder queries
    const basePathfinderParams = useMemo(() => {
        if (!sendChain || !receiveChain || !sendToken) {
            return null;
        }
        return {
            chainFrom: sendChain,
            tokenFromDenom: selectedSendToken?.denom ?? "",
            amountIn: amountInBaseUnits,
            chainTo: receiveChain,
            tokenToDenom: selectedReceiveToken?.denom ?? "",
            addresses: chainAddresses,
            slippageBps: slippageBps,
        };
    }, [
        sendChain,
        receiveChain,
        sendToken,
        amountInBaseUnits,
        chainAddresses,
        selectedSendToken,
        selectedReceiveToken,
        slippageBps,
    ]);

    // Separate parameters for smart and manual modes
    const smartPathfinderParams = useMemo(() => {
        if (!basePathfinderParams) return null;
        return { ...basePathfinderParams, smartRoute: true };
    }, [basePathfinderParams]);

    const manualPathfinderParams = useMemo(() => {
        if (!basePathfinderParams) return null;
        return { ...basePathfinderParams, smartRoute: false };
    }, [basePathfinderParams]);

    // Ready to query as soon as the route shape is known - a route can be
    // discovered (in mock-address mode) before any wallet is connected.
    const isReadyToQuery = !!(
        sendChain &&
        receiveChain &&
        sendToken &&
        amount &&
        Number.parseFloat(amount) > 0
    );

    const queryOptions = {
        debounceMs: 2000,
        autoRefreshMs: 20000,
        staleAfterMs: 15000,
    };

    // Separate queries for smart and manual modes
    const smartQuery = usePathfinderQuery(
        smartPathfinderParams,
        isReadyToQuery && mode === "smart",
        queryOptions,
        pathfinderUrl,
    );

    const manualQuery = usePathfinderQuery(
        manualPathfinderParams,
        isReadyToQuery && mode === "manual",
        queryOptions,
        pathfinderUrl,
    );

    // Select the appropriate query based on current mode
    const {
        data: pathfinderResponse,
        isLoading: routeLoading,
        isPending: routePending,
        error: routeError,
        isStale: routeIsStale,
        quoteAgeSeconds,
        refetchFresh,
    } = mode === "smart" ? smartQuery : manualQuery;

    // Route information hook
    const { routeInfo, supportsPfm, supportsWasm, isDirectRoute } = useRouteInfo(
        pathfinderResponse,
        mode,
    );

    // Extract stable setters from transfer context
    const {
        setPathfinderResponse,
        setFromChain,
        setToChain,
        setFromToken,
        setToToken,
        setAmount: setTransferAmount,
        setSenderAddress,
        setReceiverAddress,
        setMode: setTransferMode,
        setSlippage,
    } = transfer;

    // Update transfer context when pathfinder response changes
    useEffect(() => {
        setPathfinderResponse(pathfinderResponse);
    }, [pathfinderResponse, setPathfinderResponse]);

    // Sync transfer context with local state
    useEffect(() => {
        setFromChain(sendChain);
        setToChain(receiveChain);
        setFromToken(selectedSendToken);
        setToToken(selectedReceiveToken);
        setTransferAmount(amount);
        setSenderAddress(senderAddress);
        setReceiverAddress(receiverAddress);
        setTransferMode(mode);
    }, [
        sendChain,
        receiveChain,
        selectedSendToken,
        selectedReceiveToken,
        amount,
        senderAddress,
        receiverAddress,
        mode,
        setFromChain,
        setToChain,
        setFromToken,
        setToToken,
        setTransferAmount,
        setSenderAddress,
        setReceiverAddress,
        setTransferMode,
    ]);

    // Base-unit balances used by the Half / Max buttons. Max leaves enough of the chain's
    // fee token behind to pay for the transaction.
    const tokenBalance = useMemo(() => BigInt(finalTokenBalance ?? "0"), [finalTokenBalance]);
    const maxAmount = useMemo(
        () => spendableBalance(tokenBalance, sendChainData, selectedSendToken?.denom ?? ""),
        [tokenBalance, sendChainData, selectedSendToken],
    );

    // Chains the route passes through, source first. Falls back to the two endpoints.
    const routePath = useMemo((): ClientChain[] => {
        const ids = (() => {
            if (!pathfinderResponse?.success) return [];
            switch (pathfinderResponse.route.case) {
                case "indirect":
                case "brokerSwap":
                    return pathfinderResponse.route.value.path;
                default:
                    return [sendChain, receiveChain];
            }
        })();
        return ids.map((id) => getChainById(id)).filter((c): c is ClientChain => c !== undefined);
    }, [pathfinderResponse, sendChain, receiveChain, getChainById]);

    // The swap runs on the DEX chain in the path (the quote's `broker` is not guaranteed to be a chain id)
    const swapChainId =
        pathfinderResponse?.success && pathfinderResponse.route.case === "brokerSwap"
            ? (routePath.find((c) => c.is_dex)?.id ??
              pathfinderResponse.route.value.swap?.broker ??
              null)
            : null;

    // Price impact exists only for swaps; it is the portal's only value signal (no USD prices)
    const impact = useMemo(() => getResponseImpact(pathfinderResponse), [pathfinderResponse]);
    const highImpact = impact !== null && impact.pct >= HIGH_IMPACT_PCT;

    // A high price impact must be acknowledged for this exact quote's inputs
    const ackKey = `${sendChain}|${receiveChain}|${sendToken}|${receiveToken}|${amount}|${mode}`;
    const [ackedKey, setAckedKey] = useState<string | null>(null);
    const acknowledged = ackedKey === ackKey;
    const needsAcknowledge = highImpact && !acknowledged;

    // Expected output for the "You receive" row
    const outputLabel = useMemo(() => {
        if (!routeInfo || !selectedReceiveToken) return null;
        const decimals = selectedReceiveToken.decimals ?? 6;
        return (Number(routeInfo.expectedOutput) / 10 ** decimals).toLocaleString(undefined, {
            maximumFractionDigits: decimals > 6 ? 6 : decimals,
        });
    }, [routeInfo, selectedReceiveToken]);

    // Required chains for wallet connection. Sourced from the pathfinder's
    // own `required_chains` (populated once a discovery-mode quote comes
    // back), which already includes source, destination, and any
    // intermediate broker/PFM chains - falling back to just the two
    // endpoints before a quote has been returned.
    const requiredChains = useMemo((): ClientChain[] => {
        const chains = (
            requiredChainIds.length > 0
                ? requiredChainIds
                : [sendChain, receiveChain].filter(Boolean)
        )
            .map((chainId) => getChainById(chainId))
            .filter((chain): chain is ClientChain => chain !== undefined);
        if (chains.length > 0) return chains;

        const fallback: ClientChain[] = [];
        if (sendChainData) fallback.push(sendChainData);
        if (receiveChainData && receiveChainData.id !== sendChainData?.id) {
            fallback.push(receiveChainData);
        }
        return fallback;
    }, [requiredChainIds, sendChain, receiveChain, getChainById, sendChainData, receiveChainData]);

    // A custom recipient usually makes the destination wallet unnecessary, except when a
    // step is signed there: the source of a same-chain swap, or a final swap that has to
    // go through the user's own wallet before the output is sent on.
    const swapsInDestinationWallet = useMemo(
        () => pathfinderResponse !== null && endsWithWalletSwap(pathfinderResponse, mode),
        [pathfinderResponse, mode],
    );
    const destinationWalletOptional =
        overrideActive && receiveChain !== sendChain && !swapsInDestinationWallet;

    // Sending a swap's output on to a custom recipient takes one more transaction
    const displayedRouteInfo = useMemo(
        () =>
            routeInfo && overrideActive && swapsInDestinationWallet
                ? { ...routeInfo, stepCount: routeInfo.stepCount + 1 }
                : routeInfo,
        [routeInfo, overrideActive, swapsInDestinationWallet],
    );

    // Validation
    const isWalletReady = useMemo(() => {
        const nRequired = requiredChains.length;
        const missingChains = requiredChains.filter(
            (chain) =>
                !isConnectedToChain(chain.id) &&
                !(destinationWalletOptional && chain.id === receiveChain),
        );
        if (missingChains.length > 0)
            return { ready: false, missingChains, multiHop: nRequired > 2 };
        return { ready: true, missingChains: [], multiHop: nRequired > 2 };
    }, [requiredChains, isConnectedToChain, destinationWalletOptional, receiveChain]);

    const canSubmit = useMemo(() => {
        return (
            isWalletReady.ready &&
            (overrideTrim === "" || overrideError === null) &&
            trustAcked &&
            pathfinderResponse?.success === true &&
            // A mock-address discovery response can't be executed - only a
            // real, address-backed quote (RESPONSE_CODE_OK) can be submitted.
            pathfinderResponse?.responseCode === ResponseCode.OK &&
            !routeLoading &&
            !routePending &&
            Number.parseFloat(amount) > 0 &&
            !finalInsufficientBalance &&
            !finalBalanceLoading
        );
    }, [
        isWalletReady,
        overrideTrim,
        overrideError,
        trustAcked,
        pathfinderResponse,
        routeLoading,
        routePending,
        amount,
        finalInsufficientBalance,
        finalBalanceLoading,
    ]);

    const { startPreparing } = transfer;
    const [isRefreshing, setIsRefreshing] = useState(false);

    const handleSubmit = useCallback(async () => {
        if (!canSubmit || !pathfinderResponse) return;

        // If quote is stale, refresh it first
        if (routeIsStale) {
            setIsRefreshing(true);
            try {
                const freshResponse = await refetchFresh();
                if (!freshResponse?.success || freshResponse.responseCode !== ResponseCode.OK) {
                    setIsRefreshing(false);
                    return;
                }
                setPathfinderResponse(freshResponse);
                // The user has only seen the old quote. If the new one crosses the impact
                // threshold, stop here: the form now shows it and asks for confirmation.
                const freshImpact = getResponseImpact(freshResponse);
                if (freshImpact && freshImpact.pct >= HIGH_IMPACT_PCT && !acknowledged) {
                    setIsRefreshing(false);
                    return;
                }
            } catch {
                setIsRefreshing(false);
                return;
            }
            setIsRefreshing(false);
        }

        startPreparing();
    }, [
        canSubmit,
        pathfinderResponse,
        routeIsStale,
        refetchFresh,
        setPathfinderResponse,
        acknowledged,
        startPreparing,
    ]);

    // Debounced URL update for amount
    const debouncedUpdateURL = useDebouncedCallback((_value: string) => {
        // This is handled inside useTransferFormState now
    }, 2000);

    const wrappedHandleAmountChange = useCallback(
        (value: string) => {
            handleAmountChange(value, debouncedUpdateURL);
        },
        [handleAmountChange, debouncedUpdateURL],
    );

    return (
        <div className="flex flex-col gap-4 min-w-0">
            {/* Header */}
            <div className="flex items-end gap-4 flex-wrap">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl lg:text-[26px] font-semibold leading-tight">
                        Transfer assets
                    </h1>
                    <span className="text-sm text-base-content/55">
                        Send tokens over IBC. Pathfinder finds the route.
                    </span>
                </div>
                <div className="flex-1" />
                <WalletConnect requiredChains={requiredChains} availableChains={config.chains} />
            </div>

            {/* From / To in one card */}
            <div className="surface-glow border border-base-content/10 rounded-2xl p-1.5 flex flex-col gap-1.5">
                <FromSection
                    chains={config.chains}
                    availableSendTokens={availableSendTokens}
                    selectedSendToken={selectedSendToken}
                    sendChain={sendChain}
                    sendToken={sendToken}
                    amount={amount}
                    senderAddress={senderAddress}
                    receiveChain={receiveChain}
                    receiveToken={receiveToken}
                    formattedBalance={finalFormattedBalance}
                    tokenBalance={tokenBalance}
                    maxAmount={maxAmount}
                    insufficientBalance={finalInsufficientBalance}
                    balanceLoading={finalBalanceLoading}
                    isPending={isPending}
                    onSendChainChange={handleSendChainChange}
                    onSendTokenChange={handleSendTokenChange}
                    onAmountChange={wrappedHandleAmountChange}
                    senderBalance={senderBalance}
                />
                <div className="relative h-0 z-10 flex justify-center">
                    <button
                        type="button"
                        onClick={handleFlip}
                        disabled={isPending || !sendChain || !receiveChain}
                        aria-label="Swap source and destination"
                        title="Swap source and destination"
                        className="absolute -top-5.5 size-9 rounded-[10px] bg-base-100 border-[3px] border-base-100 outline outline-base-content/15 text-primary flex items-center justify-center hover:bg-primary/10 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <ArrowDownUp className="size-4" strokeWidth={2.4} />
                    </button>
                </div>
                <ToSection
                    availableReceiveChains={availableReceiveChains}
                    availableReceiveTokens={availableReceiveTokens}
                    receiveChain={receiveChain}
                    receiveToken={receiveToken}
                    sendChain={sendChain}
                    isPending={isPending}
                    onReceiveChainChange={handleReceiveChainChange}
                    onReceiveTokenChange={handleReceiveTokenChange}
                    recipient={receiverAddress}
                    walletAddress={walletReceiver}
                    overrideActive={overrideActive}
                    overrideValue={recipientOverride}
                    overrideError={overrideError}
                    onOverrideChange={setRecipientOverride}
                    editing={recipientEditing}
                    onEditingChange={setRecipientEditing}
                    trustAcked={trustAcked}
                    onTrustAck={(v) => setTrustAckFor(v ? overrideTrim : "")}
                    selectedReceiveToken={selectedReceiveToken}
                    outputLabel={outputLabel}
                    quoteLoading={(routeLoading || routePending) && isReadyToQuery}
                    impact={impact}
                />
            </div>

            {/* Mode + slippage */}
            {pathfinderResponse?.success && (
                <TransferModeToggle
                    mode={mode}
                    onModeChange={setMode}
                    slippageBps={slippageBps}
                    onSlippageChange={setSlippage}
                    supportsPfm={supportsPfm}
                    supportsWasm={supportsWasm}
                    isDirectRoute={isDirectRoute}
                    disabled={isPending}
                />
            )}

            {/* Route */}
            <RouteDisplay
                addressesPresent={addressesPresent}
                routeLoading={routeLoading}
                routePending={routePending}
                routeError={routeError}
                routeInfo={displayedRouteInfo}
                routeIsStale={routeIsStale}
                quoteAgeSeconds={quoteAgeSeconds}
                selectedSendToken={selectedSendToken}
                selectedReceiveToken={selectedReceiveToken}
                amount={amount}
                path={routePath}
                swapChainId={swapChainId}
                slippageBps={slippageBps}
                impact={impact}
                acknowledged={acknowledged}
                onAcknowledge={(v) => setAckedKey(v ? ackKey : null)}
                onRefresh={() => {
                    void refetchFresh();
                }}
            />

            <TransferButton
                canSubmit={canSubmit}
                isPending={isPending}
                isRefreshing={isRefreshing}
                isWalletReady={isWalletReady}
                pathfinderSuccess={pathfinderResponse?.success ?? false}
                routeLoading={routeLoading}
                routePending={routePending}
                routeIsStale={routeIsStale}
                mode={mode}
                highImpact={highImpact}
                blockReason={
                    !trustAcked
                        ? "Confirm the recipient address to continue"
                        : needsAcknowledge
                          ? "Acknowledge the price impact to continue"
                          : null
                }
                onSubmit={handleSubmit}
            />
        </div>
    );
}
