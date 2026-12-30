import { AlertCircle } from "lucide-react";
import type { ClientChain, ClientToken } from "@/components/modules/tomlTypes";
import CopyButton from "@/components/ui/common/copyButton";
import AmountInput from "@/components/ui/send/amountInput";
import AssetDropdown from "@/components/ui/send/assetDropdown";
import ChainDropdown from "@/components/ui/send/chainDropdown";
import { shortAddress } from "@/lib/address";

interface FromSectionProps {
    chains: ClientChain[];
    availableSendTokens: ClientToken[];
    selectedSendToken: ClientToken | null;
    sendChain: string;
    sendToken: string;
    amount: string;
    senderAddress: string;
    receiveChain: string;
    receiveToken: string;
    formattedBalance: string | null;
    /** whole balance in base units, for Half */
    tokenBalance?: bigint;
    /** balance minus the fee reserve in base units, for Max */
    maxAmount?: bigint;
    insufficientBalance: boolean;
    balanceLoading: boolean;
    isPending: boolean;
    onSendChainChange: (chainId: string) => void;
    onSendTokenChange: (tokenDenom: string) => void;
    onAmountChange: (value: string) => void;
    senderBalance:
        | {
              balances: {
                  denom: string;
                  amount: string;
              }[];
              pagination: {
                  total: string;
                  next_key?: null | undefined;
              };
          }
        | undefined;
}

export default function FromSection({
    chains,
    availableSendTokens,
    selectedSendToken,
    sendChain,
    sendToken,
    amount,
    senderAddress,
    receiveChain,
    receiveToken,
    formattedBalance,
    tokenBalance,
    maxAmount,
    insufficientBalance,
    balanceLoading,
    isPending,
    onSendChainChange,
    onSendTokenChange,
    onAmountChange,
    senderBalance,
}: FromSectionProps) {
    return (
        <div className="pane-glow border border-base-content/10 rounded-xl px-5 py-4.5 flex flex-col gap-3.5">
            <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-medium tracking-widest text-base-content/55">
                    FROM
                </span>
                {senderAddress && (
                    <span className="flex items-center gap-1 ml-2">
                        <span
                            className="font-mono text-xs text-base-content/60"
                            title={senderAddress}
                        >
                            {shortAddress(senderAddress)}
                        </span>
                        <CopyButton value={senderAddress} label="Copy sender address" />
                    </span>
                )}
                <div className="flex-1" />
                {selectedSendToken && senderAddress && (
                    <>
                        <span className="text-xs text-base-content/55">Balance</span>
                        <span className="font-mono text-xs font-medium text-base-content/80">
                            {balanceLoading
                                ? "…"
                                : `${formattedBalance ?? "0"} ${selectedSendToken.symbol}`}
                        </span>
                    </>
                )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
                <ChainDropdown
                    chains={chains}
                    selectedChainId={sendChain}
                    onSelect={onSendChainChange}
                    placeholder="Select source chain"
                    disabled={isPending}
                    variant="from"
                />
                <AssetDropdown
                    tokens={availableSendTokens}
                    selectedDenom={sendToken}
                    onSelect={onSendTokenChange}
                    placeholder="Select asset to send"
                    disabled={isPending || !sendChain}
                    senderBalance={senderBalance}
                />
            </div>

            <AmountInput
                value={amount}
                onChange={onAmountChange}
                token={selectedSendToken}
                disabled={isPending || !receiveChain || !receiveToken}
                balance={tokenBalance}
                maxAmount={maxAmount}
                label="Amount to send"
                hasError={insufficientBalance}
            />

            {insufficientBalance && (
                <div className="flex items-center gap-2 text-error text-xs -mt-1.5">
                    <AlertCircle className="size-3.5" />
                    <span>Amount is more than your balance</span>
                </div>
            )}
        </div>
    );
}
