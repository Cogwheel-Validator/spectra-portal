"use client";

import { ChevronDown } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientChain } from "@/components/modules/tomlTypes";
import { useWallet } from "@/context/walletContext";

interface ChainDropdownProps {
    chains: ClientChain[];
    selectedChainId: string;
    onSelect: (chainId: string) => void;
    placeholder?: string;
    disabled?: boolean;
    label?: string;
    /** kept for call-site compatibility; the redesigned pickers look the same on both sides */
    variant?: "from" | "to";
}

export default function ChainDropdown({
    chains,
    selectedChainId,
    onSelect,
    placeholder = "Select chain",
    disabled = false,
    label,
}: ChainDropdownProps) {
    const { isConnectedToChain } = useWallet();
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const dropdownRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const selectedChain = chains.find((c) => c.id === selectedChainId);

    // Filter chains based on search query
    const filteredChains = chains.filter(
        (chain) =>
            chain.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            chain.id.toLowerCase().includes(searchQuery.toLowerCase()),
    );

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
        (chainId: string) => {
            onSelect(chainId);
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
            } else if (e.key === "Enter" && filteredChains.length === 1) {
                handleSelect(filteredChains[0].id);
            }
        },
        [filteredChains, handleSelect],
    );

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
                {selectedChain ? (
                    <>
                        <Image
                            src={selectedChain.chain_logo || "/unknown.jpg"}
                            alt=""
                            width={30}
                            height={30}
                            className="rounded-full shrink-0"
                            loading="eager"
                        />
                        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                            <span className="text-sm font-semibold truncate">
                                {selectedChain.name}
                            </span>
                            <span className="font-mono text-[11.5px] text-base-content/55 truncate">
                                {selectedChain.id}
                            </span>
                        </span>
                    </>
                ) : (
                    <>
                        <span className="size-7.5 shrink-0 rounded-full bg-base-content/10 flex items-center justify-center text-base-content/50 text-sm">
                            ?
                        </span>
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
                        placeholder="Search chains..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        className="w-full mb-1 px-3 py-2 text-sm bg-base-300 border border-base-content/10 rounded-lg placeholder:text-base-content/40 focus:outline-none focus:border-primary/60"
                    />
                    <div className="max-h-64 overflow-y-auto flex flex-col gap-px">
                        {filteredChains.length === 0 ? (
                            <div className="px-3 py-3 text-sm text-base-content/55 text-center">
                                No chains found
                            </div>
                        ) : (
                            filteredChains.map((chain) => (
                                <button
                                    key={chain.id}
                                    type="button"
                                    onClick={() => handleSelect(chain.id)}
                                    className={`w-full flex items-center gap-3 px-2.5 py-2 text-left rounded-lg transition-colors ${
                                        chain.id === selectedChainId
                                            ? "bg-primary/10"
                                            : "hover:bg-base-content/5"
                                    }`}
                                >
                                    <Image
                                        src={chain.chain_logo || "/unknown.jpg"}
                                        alt=""
                                        width={26}
                                        height={26}
                                        className="rounded-full shrink-0"
                                        loading="eager"
                                    />
                                    <span className="flex-1 min-w-0 flex flex-col">
                                        <span className="text-[13px] font-semibold truncate">
                                            {chain.name}
                                        </span>
                                        <span className="font-mono text-[11px] text-base-content/55 truncate">
                                            {chain.id}
                                        </span>
                                    </span>
                                    {isConnectedToChain(chain.id) && (
                                        <span className="text-[11px] font-medium text-success">
                                            Connected
                                        </span>
                                    )}
                                    {chain.id === selectedChainId && (
                                        <span className="text-primary">✓</span>
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
