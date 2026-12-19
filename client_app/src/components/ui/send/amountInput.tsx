"use client";

import { useCallback } from "react";
import type { ClientToken } from "@/components/modules/tomlTypes";

interface AmountInputProps {
    value: string;
    onChange: (value: string) => void;
    token: ClientToken | null;
    disabled?: boolean;
    /** Spendable balance as a plain decimal string (no grouping), used by Half / Max */
    balance?: string;
    label?: string;
    hasError?: boolean;
    placeholder?: string;
}

export default function AmountInput({
    value,
    onChange,
    token,
    disabled = false,
    balance,
    label = "Amount",
    hasError = false,
    placeholder,
}: AmountInputProps) {
    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const newValue = e.target.value;
            // Allow empty string, numbers, and decimals
            if (newValue === "" || /^\d*(?:\.\d*)?$/.test(newValue)) {
                onChange(newValue);
            }
        },
        [onChange],
    );

    const handleMaxClick = useCallback(() => {
        if (balance) onChange(balance);
    }, [balance, onChange]);

    const handleHalfClick = useCallback(() => {
        if (!balance || !token) return;
        const half = Number.parseFloat(balance) / 2;
        // Trim to the token's precision so the value stays valid in base units
        onChange(half.toFixed(Math.min(token.decimals ?? 6, 8)).replace(/\.?0+$/, ""));
    }, [balance, token, onChange]);

    const isDisabled = disabled || !token;
    const canQuick = !!balance && !isDisabled && Number.parseFloat(balance) > 0;

    return (
        <div className="flex items-center gap-2.5">
            <input
                type="text"
                inputMode="decimal"
                aria-label={label}
                placeholder={
                    placeholder ?? (isDisabled ? "Select destination asset first" : "0.00")
                }
                value={value}
                onChange={handleChange}
                disabled={isDisabled}
                className={`flex-1 min-w-0 bg-transparent font-mono text-2xl sm:text-[28px] font-semibold
                    placeholder:text-base-content/30 placeholder:font-normal focus:outline-none
                    ${hasError ? "text-error" : ""}
                    ${isDisabled ? "cursor-not-allowed placeholder:text-base-content/40 placeholder:text-base" : ""}`}
            />
            {canQuick && (
                <>
                    <button
                        type="button"
                        onClick={handleHalfClick}
                        className="h-8 px-3 rounded-lg border border-base-content/15 text-xs font-semibold text-base-content/80 hover:bg-base-content/5 transition-colors"
                    >
                        Half
                    </button>
                    <button
                        type="button"
                        onClick={handleMaxClick}
                        className="h-8 px-3 rounded-lg border border-primary/40 bg-primary/10 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                    >
                        Max
                    </button>
                </>
            )}
        </div>
    );
}
