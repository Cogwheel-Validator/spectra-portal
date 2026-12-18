"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { type ThemePreference, useTheme } from "./ThemeProvider";

const NEXT: Record<ThemePreference, ThemePreference> = {
    light: "dark",
    dark: "system",
    system: "light",
};

const LABEL: Record<ThemePreference, string> = {
    light: "Light",
    dark: "Dark",
    system: "System",
};

const ICON = { light: Sun, dark: Moon, system: Monitor } as const;

export default function ThemeToggleButton({
    className,
    showLabel = false,
}: {
    className?: string;
    showLabel?: boolean;
}) {
    const { preference, setPreference } = useTheme();
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const current: ThemePreference = mounted && preference ? preference : "system";
    const next = NEXT[current];
    const Icon = ICON[current];
    const title = `Theme: ${LABEL[current]}. Switch to ${LABEL[next].toLowerCase()}`;

    return (
        <button
            type="button"
            onClick={() => setPreference(next)}
            title={title}
            aria-label={title}
            className={className}
        >
            <Icon strokeWidth={1.9} className="size-4" />
            {showLabel && <span>{LABEL[current]} theme</span>}
        </button>
    );
}
