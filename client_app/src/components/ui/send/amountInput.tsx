"use client";

import { useCallback } from "react";
import type { ClientToken } from "@/components/modules/tomlTypes";
import { baseUnitsToDecimalString } from "@/lib/utils";

interface AmountInputProps {
    value: string;
    onChange: (value: string) => void;
    token: ClientToken | null;
    disabled?: boolean;
    /** Whole balance in base units, used by Half */
    balance?: bigint;
    /** Balance left after setting transaction fees aside, in base units, used by Max */
    maxAmount?: bigint;
    label?: string;
    hasError?: boolean;
    placeholder?: string;
}

export default function AmountInput({
    value,
    onChange,
    token,
    disabled = false,
    balance = 0n,
    maxAmount = 0n,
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
        if (token) onChange(baseUnitsToDecimalString(maxAmount, token.decimals ?? 6));
    }, [maxAmount, token, onChange]);

    const handleHalfClick = useCallback(() => {
        if (!token) return;
        const half = balance / 2n;
        // On a tiny balance even half can eat into what the fees need
        const amount = half < maxAmount ? half : maxAmount;
        onChange(baseUnitsToDecimalString(amount, token.decimals ?? 6));
    }, [balance, maxAmount, token, onChange]);

    const isDisabled = disabled || !token;
    const canQuick = !isDisabled && maxAmount > 0n;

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
