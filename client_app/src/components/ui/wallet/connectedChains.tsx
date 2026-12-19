"use client";

import { Wallet } from "lucide-react";
import Image from "next/image";
import type { ClientChain } from "@/components/modules/tomlTypes";
import CopyButton from "@/components/ui/common/copyButton";
import { useWallet } from "@/context/walletContext";
import { shortAddress } from "@/lib/address";

/** Sidebar card listing the chains the wallet is connected to. */
export default function ConnectedChains({ chains }: { chains: ClientChain[] }) {
    const { connectedChainIds, getAddress } = useWallet();
    const connected = chains.filter((c) => connectedChainIds.includes(c.id));

    return (
        <div className="surface-glow border border-base-content/10 rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-4.5 py-3.5 border-b border-base-content/10">
                <Wallet className="size-3.75 text-base-content/55" strokeWidth={2} />
                <span className="text-sm font-semibold">Connected chains</span>
                <div className="flex-1" />
                <span
                    className={`text-xs font-medium ${connected.length > 0 ? "text-success" : "text-base-content/55"}`}
                >
                    {connected.length} connected
                </span>
            </div>
            {connected.length === 0 ? (
                <p className="px-4.5 py-4 text-[13px] leading-relaxed text-base-content/60">
                    No wallet connected yet. Connect from the button above; the portal only asks for
                    the chains your route touches.
                </p>
            ) : (
                connected.map((c) => (
                    <div
                        key={c.id}
                        className="flex items-center gap-2.5 px-4.5 py-2.5 border-b border-base-content/5 last:border-b-0"
                    >
                        <Image
                            src={c.chain_logo || "/unknown.jpg"}
                            alt=""
                            width={26}
                            height={26}
                            className="rounded-full"
                        />
                        <span className="flex flex-col min-w-0 flex-1">
                            <span className="text-xs font-semibold truncate">{c.name}</span>
                            <span className="font-mono text-xs text-base-content/55 truncate">
                                {shortAddress(getAddress(c.id) ?? "")}
                            </span>
                        </span>
                        <CopyButton
                            value={getAddress(c.id) ?? ""}
                            label={`Copy ${c.name} address`}
                        />
                    </div>
                ))
            )}
        </div>
    );
}
