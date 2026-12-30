"use client";

import { Hand, SlidersHorizontal, Zap } from "lucide-react";
import { useState } from "react";
import type { TransferMode } from "@/context/transferContext";

interface TransferModeToggleProps {
    mode: TransferMode;
    onModeChange: (mode: TransferMode) => void;
    slippageBps: number;
    onSlippageChange: (bps: number) => void;
    disabled?: boolean;
    supportsPfm?: boolean;
    supportsWasm?: boolean;
    isDirectRoute?: boolean;
}

const SLIPPAGE_PRESETS = [50, 100, 200, 500]; // 0.5%, 1%, 2%, 5%

export default function TransferModeToggle({
    mode,
    onModeChange,
    slippageBps,
    onSlippageChange,
    disabled = false,
    supportsPfm = false,
    supportsWasm = false,
    isDirectRoute = false,
}: TransferModeToggleProps) {
    const [customSlippage, setCustomSlippage] = useState("");

    const showSmartOption = !isDirectRoute;
    const smartActive = mode === "smart" && showSmartOption;

    const handleCustomSlippageChange = (value: string) => {
        setCustomSlippage(value);
        const numValue = Number.parseFloat(value);
        if (!Number.isNaN(numValue) && numValue > 0 && numValue <= 50) {
            onSlippageChange(Math.round(numValue * 100)); // percent -> bps
        }
    };

    const segment = (active: boolean, off: boolean) =>
        `flex-1 h-9 flex items-center justify-center gap-2 rounded-[7px] text-[13px] font-semibold transition-colors ${
            active
                ? "bg-primary text-primary-content shadow"
                : "text-base-content/70 hover:text-base-content hover:bg-base-content/5"
        } ${off ? "opacity-45 cursor-not-allowed" : "cursor-pointer"}`;

    const description = smartActive
        ? `Smart executes the route in the fewest transactions, using ${
              supportsWasm
                  ? "a WASM contract"
                  : supportsPfm
                    ? "packet forwarding (PFM)"
                    : "direct transfers"
          }.`
        : isDirectRoute
          ? "These chains share a direct channel, so this is a single IBC transfer."
          : "Manual sends each hop as its own transaction. You approve every step and need gas on each chain.";

    return (
        <div className="surface-glow border border-base-content/10 rounded-2xl px-5 py-4 flex flex-col gap-3">
            <div className="flex items-center gap-4 flex-wrap">
                <span className="text-sm font-semibold">Transfer mode</span>
                <div className="flex-1" />
                <fieldset className="flex gap-0.5 w-full sm:w-75 m-0 min-w-0 bg-base-300 border border-base-content/10 rounded-[9px] p-0.75">
                    <legend className="sr-only">Transfer mode</legend>
                    <button
                        type="button"
                        onClick={() => onModeChange("smart")}
                        disabled={disabled || !showSmartOption}
                        aria-pressed={smartActive}
                        className={segment(smartActive, disabled || !showSmartOption)}
                    >
                        <Zap className="size-3.5" /> Smart
                    </button>
                    <button
                        type="button"
                        onClick={() => onModeChange("manual")}
                        disabled={disabled}
                        aria-pressed={!smartActive}
                        className={segment(!smartActive, disabled)}
                    >
                        <Hand className="size-3.5" /> Manual
                    </button>
                </fieldset>
            </div>

            <p className="text-sm leading-relaxed text-base-content/70">{description}</p>

            {/*Not the best way to do it.
               TODO: In the future we need to verify if there is a swap operation.
               For now just show it but it might be confusing.
            */}
            {showSmartOption && (
                <div className="flex items-center gap-2.5 flex-wrap pt-3 border-t border-base-content/10">
                    <SlidersHorizontal className="size-3.75 text-base-content/55" />
                    <span className="text-[13px] font-medium">Slippage tolerance</span>
                    <span className="text-xs text-base-content/55">Applies to swaps only</span>
                    <div className="flex-1" />
                    {SLIPPAGE_PRESETS.map((preset) => (
                        <button
                            key={preset}
                            type="button"
                            aria-pressed={slippageBps === preset}
                            onClick={() => {
                                onSlippageChange(preset);
                                setCustomSlippage("");
                            }}
                            className={`h-8 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                                slippageBps === preset
                                    ? "border-primary/50 bg-primary/10 text-primary"
                                    : "border-base-content/15 text-base-content/75 hover:bg-base-content/5"
                            }`}
                        >
                            {preset / 100}%
                        </button>
                    ))}
                    <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Custom slippage percent"
                        placeholder="Custom %"
                        value={customSlippage}
                        onChange={(e) => handleCustomSlippageChange(e.target.value)}
                        className="h-8 w-22 px-2.5 text-xs bg-base-300 border border-base-content/10 rounded-lg placeholder:text-base-content/40 focus:outline-none focus:border-primary/60"
                    />
                </div>
            )}
            {showSmartOption && slippageBps > 300 && (
                <p className="text-xs text-warning">
                    High slippage may result in an unfavorable rate.
                </p>
            )}
        </div>
    );
}
