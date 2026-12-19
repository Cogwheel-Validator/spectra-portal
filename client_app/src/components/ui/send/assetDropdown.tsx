"use client";

import { ChevronDown, Coins } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClientToken } from "@/components/modules/tomlTypes";
import { formatBaseUnitsForDisplay } from "@/lib/utils";

interface AssetDropdownProps {
    tokens: ClientToken[];
    selectedDenom: string;
    onSelect: (denom: string) => void;
    placeholder?: string;
    disabled?: boolean;
    label?: string;
    showIcon?: boolean;
    senderBalance?:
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

export default function AssetDropdown({
    tokens,
    selectedDenom,
    onSelect,
    placeholder = "Select token",
    disabled = false,
    label,
    showIcon = true,
    senderBalance,
}: AssetDropdownProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const selectedToken = tokens.find((t) => t.denom === selectedDenom);

    const balanceMap = useMemo(() => {
        if (!senderBalance) return new Map();
        return new Map(
            senderBalance.balances.map((b: { denom: string; amount: string }) => [
                b.denom,
                BigInt(b.amount),
            ]),
        );
    }, [senderBalance]);

    // Filter tokens based on search query
    const filteredTokens = tokens.filter(
        (token) =>
            token.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
            token.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            token.denom.toLowerCase().includes(searchQuery.toLowerCase()),
    );

    // Group tokens by native vs IBC
    const nativeTokens = filteredTokens.filter((t) => t.is_native);
    const ibcTokens = filteredTokens.filter((t) => !t.is_native);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setSearchQuery("");
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Focus search input when dropdown opens
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    const handleSelect = useCallback(
        (denom: string) => {
            onSelect(denom);
            setIsOpen(false);
            setSearchQuery("");
        },
        [onSelect],
    );

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsOpen(false);
                setSearchQuery("");
            } else if (e.key === "Enter" && filteredTokens.length === 1) {
                handleSelect(filteredTokens[0].denom);
            }
        },
        [filteredTokens, handleSelect],
    );

    const TokenIcon = ({ token }: { token: ClientToken }) => {
        if (token.icon) {
            return (
                <Image
                    src={token.icon}
                    alt={token.symbol}
                    width={28}
                    height={28}
                    className="rounded-full"
                    loading="eager"
                />
            );
        }
        return (
            <div className="size-7 rounded-full bg-base-content/10 flex items-center justify-center">
                <Coins className="size-4 text-base-content/70" />
            </div>
        );
    };

    const TokenRow = ({ token, isSelected }: { token: ClientToken; isSelected: boolean }) => {
        const bal = balanceMap.get(token.denom);
        return (
            <button
                key={token.denom}
                type="button"
                onClick={() => handleSelect(token.denom)}
                className={`w-full flex items-center gap-3 px-2.5 py-2 text-left rounded-lg transition-colors ${
                    isSelected ? "bg-primary/10" : "hover:bg-base-content/5"
                }`}
            >
                {showIcon && <TokenIcon token={token} />}
                <div className="flex flex-col flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold">{token.symbol}</span>
                        {!token.is_native && (
                            <span className="text-[10.5px] px-1.5 rounded border border-base-content/15 bg-base-content/5 text-base-content/60">
                                IBC
                            </span>
                        )}
                    </div>
                    <span className="text-[11px] text-base-content/55 truncate">
                        {token.name}
                        {token.origin_chain_name && !token.is_native
                            ? ` · from ${token.origin_chain_name}`
                            : ""}
                    </span>
                </div>
                {bal && (
                    <span className="font-mono text-xs text-base-content/80">
                        {formatBaseUnitsForDisplay(bal.toString(), token.decimals ?? 6, 2)}
                    </span>
                )}
                {isSelected && <span className="text-primary">✓</span>}
            </button>
        );
    };

    return (
        <div className="relative" ref={dropdownRef}>
            {label && (
                <span className="text-xs font-medium text-base-content/60 mb-1 block">{label}</span>
            )}

            <button
                type="button"
                onClick={() => !disabled && setIsOpen(!isOpen)}
                disabled={disabled}
                aria-label={placeholder}
                aria-expanded={isOpen}
                className={`
                    w-full min-h-13 flex items-center gap-3 px-3 py-2 text-left
                    bg-base-100 rounded-xl border border-base-content/10
                    transition-colors duration-150
                    ${disabled ? "opacity-50 cursor-not-allowed" : "hover:border-base-content/25 cursor-pointer"}
                    ${isOpen ? "border-primary/60" : ""}
                `}
            >
                {selectedToken ? (
                    <>
                        {showIcon && <TokenIcon token={selectedToken} />}
                        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <span className="text-sm font-semibold truncate">
                                {selectedToken.symbol}
                            </span>
                            <span className="text-[11.5px] text-base-content/55 truncate">
                                {selectedToken.name}
                            </span>
                        </span>
                    </>
                ) : (
                    <>
                        <div className="size-7 shrink-0 rounded-full bg-base-content/10 flex items-center justify-center">
                            <Coins className="size-4 text-base-content/55" />
                        </div>
                        <span className="flex-1 text-sm text-base-content/55">{placeholder}</span>
                    </>
                )}
                <ChevronDown
                    className={`size-4 shrink-0 text-base-content/55 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                />
            </button>

            {isOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1.5 bg-base-100 border border-base-content/15 rounded-xl shadow-2xl p-1.5">
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder="Search assets..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full mb-1 px-3 py-2 text-sm bg-base-300 border border-base-content/10 rounded-lg placeholder:text-base-content/40 focus:outline-none focus:border-primary/60"
                    />
                    <div className="max-h-72 overflow-y-auto flex flex-col gap-px">
                        {filteredTokens.length === 0 ? (
                            <div className="px-3 py-3 text-sm text-base-content/55 text-center">
                                No assets found
                            </div>
                        ) : (
                            <>
                                {nativeTokens.length > 0 && (
                                    <>
                                        <div className="px-2.5 pt-2 pb-1 font-mono text-[10.5px] tracking-widest text-base-content/55">
                                            NATIVE ASSETS
                                        </div>
                                        {nativeTokens.map((token) => (
                                            <TokenRow
                                                key={token.denom}
                                                token={token}
                                                isSelected={token.denom === selectedDenom}
                                            />
                                        ))}
                                    </>
                                )}
                                {ibcTokens.length > 0 && (
                                    <>
                                        <div className="px-2.5 pt-2 pb-1 font-mono text-[10.5px] tracking-widest text-base-content/55">
                                            IBC ASSETS
                                        </div>
                                        {ibcTokens.map((token) => (
                                            <TokenRow
                                                key={token.denom}
                                                token={token}
                                                isSelected={token.denom === selectedDenom}
                                            />
                                        ))}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
