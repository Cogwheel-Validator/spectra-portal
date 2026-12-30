"use client";

import { ArrowLeftRight, FileText, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type JSX, useEffect, useRef, useState } from "react";
import ThemeToggleButton from "@/lib/theme/ThemeToggleButton";
import { ThemedImage } from "../common/themedImage";

const EXPLORER_URL = "https://thespectra.io";
const DOCS_URL = "https://docs.cogwheel.zone/spectra-portal";

const linkBase =
    "h-9 flex items-center gap-2 px-3 rounded-lg text-[13.5px] font-semibold no-underline transition-colors";
const linkIdle = "text-base-content/75 hover:text-base-content hover:bg-base-content/5";
const linkActive = "text-primary bg-primary/10";

export default function AppHeader(): JSX.Element {
    const pathname = usePathname();
    const [open, setOpen] = useState(false);
    const onTransfer = pathname.startsWith("/transfer");

    // Close the phone menu on navigation
    // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger
    useEffect(() => setOpen(false), [pathname]);

    // Escape dismisses the phone menu and hands focus back to its toggle
    const toggleRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            setOpen(false);
            toggleRef.current?.focus();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open]);

    const nav = (
        <>
            <Link
                href="/transfer"
                aria-current={onTransfer ? "page" : undefined}
                className={`${linkBase} ${onTransfer ? linkActive : linkIdle}`}
            >
                <ArrowLeftRight className="size-4" strokeWidth={2} />
                Transfer
            </Link>
            <Link
                href={DOCS_URL}
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
                className={`${linkBase} ${linkIdle}`}
            >
                <FileText className="size-4" strokeWidth={2} />
                Docs{" "}
                <span aria-hidden="true" className="text-base-content/50">
                    ↗
                </span>
            </Link>
            <Link
                href={EXPLORER_URL}
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
                className={`${linkBase} ${linkIdle}`}
            >
                Explorer{" "}
                <span aria-hidden="true" className="text-base-content/50">
                    ↗
                </span>
            </Link>
        </>
    );

    return (
        <header className="sticky top-0 z-40 bg-base-300 border-b border-base-content/10">
            <div className="flex items-center gap-5 h-16 px-4 sm:px-8">
                <Link href={"/"}>
                    <ThemedImage
                        lightSrc={"/logo_b.png"}
                        darkSrc={"/logo.png"}
                        alt="Spectra Portal"
                        width={1550}
                        height={400}
                        className="w-24 lg:w-32"
                        loading="eager"
                    />
                </Link>
                <nav aria-label="Main" className="hidden md:flex gap-1 ml-4">
                    {nav}
                </nav>
                <div className="flex-1" />
                <ThemeToggleButton className="size-9 inline-flex items-center justify-center rounded-lg border border-base-content/15 text-base-content/75 hover:text-base-content hover:bg-base-content/5 transition-colors" />
                <button
                    ref={toggleRef}
                    type="button"
                    className="md:hidden size-9 inline-flex items-center justify-center rounded-lg border border-base-content/15"
                    onClick={() => setOpen((v) => !v)}
                    aria-label="Toggle menu"
                    aria-expanded={open}
                >
                    {open ? <X className="size-5" /> : <Menu className="size-5" />}
                </button>
            </div>
            {open && (
                <nav
                    aria-label="Main"
                    className="md:hidden flex flex-col gap-1 px-4 pb-3 border-t border-base-content/10 pt-3"
                >
                    {nav}
                </nav>
            )}
        </header>
    );
}
