"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Icon button that copies `value` to the clipboard and briefly shows a check. */
export default function CopyButton({
    value,
    label = "Copy address",
    className = "",
}: {
    value: string;
    label?: string;
    className?: string;
}) {
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
        },
        [],
    );

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1500);
        } catch {
            // clipboard unavailable (insecure context / permission denied): nothing to do
        }
    };

    return (
        <button
            type="button"
            onClick={copy}
            aria-label={copied ? "Copied" : label}
            title={copied ? "Copied" : label}
            className={`inline-flex items-center justify-center size-6 shrink-0 rounded-md text-base-content/55 hover:text-base-content hover:bg-base-content/10 transition-colors ${className}`}
        >
            {copied ? (
                <Check className="size-3.5 text-success" strokeWidth={2.6} />
            ) : (
                <Copy className="size-3.5" />
            )}
        </button>
    );
}
