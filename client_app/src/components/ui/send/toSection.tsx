import { AlertTriangle, Loader2, Pencil } from "lucide-react";
import type { ClientChain, ClientToken } from "@/components/modules/tomlTypes";
import CopyButton from "@/components/ui/common/copyButton";
import AssetDropdown from "@/components/ui/send/assetDropdown";
import ChainDropdown from "@/components/ui/send/chainDropdown";
import { type ImpactInfo, PriceImpactInline } from "@/components/ui/send/priceImpact";
import { shortAddress } from "@/lib/address";

interface ToSectionProps {
    availableReceiveChains: ClientChain[];
    availableReceiveTokens: ClientToken[];
    receiveChain: string;
    receiveToken: string;
    sendChain: string;
    isPending: boolean;
    onReceiveChainChange: (chainId: string) => void;
    onReceiveTokenChange: (tokenDenom: string) => void;
    /** address that will receive the funds (override if active, else connected wallet) */
    recipient: string;
    /** connected wallet address on the destination chain, if any */
    walletAddress: string;
    /** the user is sending to an address other than their own wallet */
    overrideActive: boolean;
    overrideValue: string;
    overrideError: string | null;
    onOverrideChange: (value: string) => void;
    /** whether the custom-recipient editor is open */
    editing: boolean;
    onEditingChange: (open: boolean) => void;
    trustAcked: boolean;
    onTrustAck: (v: boolean) => void;
    selectedReceiveToken: ClientToken | null;
    /** expected output, already formatted for display; null until a quote exists */
    outputLabel: string | null;
    quoteLoading: boolean;
    impact: ImpactInfo | null;
}

export default function ToSection({
    availableReceiveChains,
    availableReceiveTokens,
    receiveChain,
    receiveToken,
    sendChain,
    isPending,
    onReceiveChainChange,
    onReceiveTokenChange,
    recipient,
    walletAddress,
    overrideActive,
    overrideValue,
    overrideError,
    onOverrideChange,
    editing: editorOpen,
    onEditingChange,
    trustAcked,
    onTrustAck,
    selectedReceiveToken,
    outputLabel,
    quoteLoading,
    impact,
}: ToSectionProps) {
    const editing = editorOpen || (!walletAddress && !!receiveChain);
    const prefix = availableReceiveChains.find((c) => c.id === receiveChain)?.bech32_prefix;

    return (
        <div className="pane-glow border border-base-content/10 rounded-xl px-5 py-4.5 flex flex-col gap-3.5">
            <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-medium tracking-widest text-base-content/55">
                    TO
                </span>
                <div className="flex-1" />
                <span className="text-xs text-base-content/55">Recipient</span>
                {recipient ? (
                    <>
                        <span
                            className="font-mono text-xs font-medium text-base-content/80"
                            title={recipient}
                        >
                            {shortAddress(recipient)}
                        </span>
                        <CopyButton value={recipient} label="Copy recipient address" />
                        {overrideActive ? (
                            <span className="text-[11px] font-medium text-warning bg-warning/10 border border-warning/30 px-1.5 rounded">
                                Custom address
                            </span>
                        ) : (
                            <span className="text-[11px] font-medium text-success bg-success/10 border border-success/30 px-1.5 rounded">
                                Your wallet
                            </span>
                        )}
                    </>
                ) : (
                    <span className="text-xs text-base-content/55">
                        {receiveChain ? "No wallet connected" : "—"}
                    </span>
                )}
                {receiveChain && !editing && (
                    <button
                        type="button"
                        onClick={() => onEditingChange(true)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                        <Pencil className="size-3" /> Change
                    </button>
                )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
                <ChainDropdown
                    chains={availableReceiveChains}
                    selectedChainId={receiveChain}
                    onSelect={onReceiveChainChange}
                    placeholder="Select destination chain"
                    disabled={isPending || !sendChain}
                    variant="to"
                />
                <AssetDropdown
                    tokens={availableReceiveTokens}
                    selectedDenom={receiveToken}
                    onSelect={onReceiveTokenChange}
                    placeholder="Select asset to receive"
                    disabled={isPending || !receiveChain}
                />
            </div>

            {editing && receiveChain && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-base-content/10 bg-base-100 p-3.5">
                    <div className="flex items-center gap-2">
                        <label htmlFor="recipient-override" className="text-xs font-semibold">
                            Send to a different address
                        </label>
                        <div className="flex-1" />
                        {walletAddress && (
                            <button
                                type="button"
                                onClick={() => {
                                    onOverrideChange("");
                                    onEditingChange(false);
                                }}
                                className="text-xs font-semibold text-primary hover:underline"
                            >
                                Use my wallet
                            </button>
                        )}
                    </div>
                    <input
                        id="recipient-override"
                        type="text"
                        spellCheck={false}
                        autoComplete="off"
                        placeholder={`${prefix ?? "cosmos"}1…`}
                        value={overrideValue}
                        onChange={(e) => onOverrideChange(e.target.value)}
                        className={`w-full h-10 px-3 font-mono text-[13px] bg-base-300 border rounded-lg placeholder:text-base-content/35 focus:outline-none ${
                            overrideError && overrideValue.trim() !== ""
                                ? "border-error/60"
                                : "border-base-content/10 focus:border-primary/60"
                        }`}
                    />
                    {overrideError && overrideValue.trim() !== "" && (
                        <span className="text-xs text-error">{overrideError}</span>
                    )}

                    {overrideActive && (
                        <div className="flex flex-col gap-2.5 rounded-lg border border-warning/35 bg-warning/5 p-3">
                            <div className="flex items-start gap-2.5">
                                <AlertTriangle className="size-4 mt-0.5 shrink-0 text-warning" />
                                <p className="text-[13px] leading-relaxed">
                                    IBC transfers cannot be reversed. Do <strong>not</strong> send
                                    to an exchange (CEX) deposit address, or to any address whose
                                    keys you don&apos;t control on{" "}
                                    <span className="font-mono">{receiveChain}</span>. Exchanges
                                    often don&apos;t credit IBC deposits and the funds can be lost
                                    for good.
                                </p>
                            </div>
                            <label className="flex items-start gap-2.5 cursor-pointer text-[13px] font-medium">
                                <input
                                    type="checkbox"
                                    className="checkbox checkbox-warning checkbox-sm mt-0.5"
                                    checked={trustAcked}
                                    onChange={(e) => onTrustAck(e.target.checked)}
                                />
                                I confirm this is a self-custody wallet I trust (not an exchange),
                                and that it supports receiving on this chain.
                            </label>
                        </div>
                    )}
                </div>
            )}

            <div className="flex items-baseline gap-2.5">
                <span className="text-xs text-base-content/55 w-21 shrink-0">You receive</span>
                {quoteLoading ? (
                    <Loader2 className="size-4 animate-spin text-base-content/50 self-center" />
                ) : outputLabel ? (
                    <>
                        <span className="font-mono text-2xl font-semibold text-accent">
                            ≈ {outputLabel}
                        </span>
                        <span className="font-mono text-sm font-medium text-base-content/55">
                            {selectedReceiveToken?.symbol}
                        </span>
                    </>
                ) : (
                    <span className="font-mono text-2xl text-base-content/30">—</span>
                )}
            </div>

            {impact && <PriceImpactInline impact={impact} />}
        </div>
    );
}
