"use client";

import { Check, X } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import type { ClientConfig } from "@/components/modules/tomlTypes";

interface ChainProgressProps {
    chainPath: string[];
    currentChainIndex: number;
    config: ClientConfig;
    status: "pending" | "executing" | "completed" | "failed";
    // When set (multi-hop tracking), chain states use this 0–100% instead of step-based index
    progressPercent?: number | null;
    // Total chains in path for multi-hop (e.g. 4 → 25% per chain); used with progressPercent
    progressTotalChains?: number | null;
}

type NodeState = "completed" | "active" | "failed" | "pending";
type LinkState = "done" | "loading" | "failed" | "pending";

export default function ChainProgress({
    chainPath,
    currentChainIndex,
    config,
    status,
    progressPercent,
    progressTotalChains,
}: ChainProgressProps) {
    const usePercentProgress =
        progressPercent != null &&
        progressTotalChains != null &&
        progressTotalChains > 0 &&
        chainPath.length > 0;
    const completedChains = usePercentProgress
        ? Math.min(Math.round((progressPercent / 100) * progressTotalChains), chainPath.length)
        : null;
    const effectiveChainIndex =
        usePercentProgress && completedChains !== null
            ? Math.min(completedChains, chainPath.length - 1)
            : currentChainIndex;

    const nodeState = (index: number): NodeState => {
        if (status === "completed") return "completed";
        if (status === "failed" && index === effectiveChainIndex) return "failed";
        if (usePercentProgress && completedChains !== null) {
            if (index < completedChains) return "completed";
            if (index === completedChains && status === "executing") return "active";
            return "pending";
        }
        if (index < currentChainIndex) return "completed";
        if (index === currentChainIndex) return "active";
        return "pending";
    };

    // A link fills while funds are in flight toward its destination node, and turns
    // solid green once that node is confirmed.
    const linkState = (index: number): LinkState => {
        const from = nodeState(index);
        const to = nodeState(index + 1);
        if (to === "completed") return "done";
        if (to === "failed") return "failed";
        if (from === "completed" && to === "active") return "loading";
        return "pending";
    };

    return (
        <div className="flex items-start">
            {chainPath
                .map((chainId, n) => ({ chainId, key: `${chainId}-${n}` }))
                .map(({ chainId, key }, index) => {
                    const chain = config.chains.find((c) => c.id === chainId);
                    const state = nodeState(index);
                    const isFirst = index === 0;
                    const isLast = index === chainPath.length - 1;
                    const role = isFirst ? "Source" : isLast ? "Destination" : "Via";
                    const link = index < chainPath.length - 1 ? linkState(index) : null;

                    return (
                        <div key={key} className="contents">
                            <div className="flex flex-col items-center gap-1.5 w-24 shrink-0">
                                <motion.span
                                    className={`relative size-13 rounded-full border-2 p-0.75 flex transition-colors duration-500 ${
                                        state === "completed"
                                            ? "border-success"
                                            : state === "active"
                                              ? "border-primary"
                                              : state === "failed"
                                                ? "border-error"
                                                : "border-base-content/15"
                                    }`}
                                    animate={
                                        state === "active"
                                            ? {
                                                  boxShadow: [
                                                      "0 0 0 0 color-mix(in oklab, var(--color-primary) 35%, transparent)",
                                                      "0 0 0 8px color-mix(in oklab, var(--color-primary) 0%, transparent)",
                                                  ],
                                              }
                                            : { boxShadow: "0 0 0 0 transparent" }
                                    }
                                    transition={
                                        state === "active"
                                            ? { duration: 1.6, repeat: Infinity, ease: "easeOut" }
                                            : { duration: 0.3 }
                                    }
                                >
                                    <Image
                                        src={chain?.chain_logo || "/unknown.jpg"}
                                        alt=""
                                        width={42}
                                        height={42}
                                        className={`rounded-full transition-opacity duration-500 ${state === "pending" ? "opacity-50" : ""}`}
                                    />
                                    {(state === "completed" || state === "failed") && (
                                        <motion.span
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            transition={{
                                                type: "spring",
                                                stiffness: 400,
                                                damping: 18,
                                            }}
                                            className={`absolute -right-1 -bottom-1 size-4.5 rounded-full border-2 border-base-100 flex items-center justify-center ${
                                                state === "completed" ? "bg-success" : "bg-error"
                                            }`}
                                        >
                                            {state === "completed" ? (
                                                <Check
                                                    className="size-2.5 text-success-content"
                                                    strokeWidth={4}
                                                />
                                            ) : (
                                                <X
                                                    className="size-2.5 text-error-content"
                                                    strokeWidth={4}
                                                />
                                            )}
                                        </motion.span>
                                    )}
                                </motion.span>
                                <span
                                    className={`text-[13px] font-semibold text-center transition-colors ${
                                        state === "pending" ? "text-base-content/55" : ""
                                    }`}
                                >
                                    {chain?.name || chainId}
                                </span>
                                <span className="text-[11px] text-base-content/50">{role}</span>
                            </div>

                            {link && (
                                <div className="flex-1 min-w-8 pt-6.25">
                                    <div className="relative h-1 rounded-full bg-base-content/15 overflow-visible">
                                        <motion.div
                                            className="absolute inset-y-0 left-0 rounded-full"
                                            initial={false}
                                            animate={
                                                link === "done"
                                                    ? {
                                                          width: "100%",
                                                          backgroundColor: "var(--color-success)",
                                                      }
                                                    : link === "failed"
                                                      ? {
                                                            width: "100%",
                                                            backgroundColor: "var(--color-error)",
                                                        }
                                                      : link === "loading"
                                                        ? {
                                                              width: "88%",
                                                              backgroundColor:
                                                                  "var(--color-primary)",
                                                          }
                                                        : {
                                                              width: "0%",
                                                              backgroundColor:
                                                                  "var(--color-primary)",
                                                          }
                                            }
                                            // loading creeps forward and never reaches the end on its
                                            // own; "done" snaps it shut quickly and turns it green
                                            transition={
                                                link === "loading"
                                                    ? { duration: 25, ease: "easeOut" }
                                                    : { duration: 0.6, ease: "easeOut" }
                                            }
                                        />
                                        {link === "loading" && (
                                            <span
                                                className="absolute -top-0.5 size-2 rounded-full bg-primary"
                                                style={{
                                                    boxShadow: "0 0 10px var(--color-primary)",
                                                    animation: "spectra-flow 1.4s linear infinite",
                                                }}
                                            />
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
        </div>
    );
}
