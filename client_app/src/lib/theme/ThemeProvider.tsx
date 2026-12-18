"use client";

import { ThemeProvider as NextThemesProvider, useTheme as useNextTheme } from "next-themes";
import { type ReactNode, useEffect } from "react";

export type ThemePreference = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "spectra-theme";

function isPreference(value: unknown): value is ThemePreference {
    return value === "light" || value === "dark" || value === "system";
}

// next-themes returns whatever is in localStorage without validating it, so a
// stale or hand-edited value would otherwise flow into the UI. Reset it once.
function StorageGuard() {
    const { theme, setTheme } = useNextTheme();
    useEffect(() => {
        if (theme !== undefined && !isPreference(theme)) {
            setTheme("system");
        }
    }, [theme, setTheme]);
    return null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    return (
        <NextThemesProvider
            attribute="data-theme"
            storageKey={THEME_STORAGE_KEY}
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
        >
            <StorageGuard />
            {children}
        </NextThemesProvider>
    );
}

export function useTheme() {
    const { theme, resolvedTheme, setTheme } = useNextTheme();
    return {
        /** What the user picked; undefined until mounted, or if storage held an unknown value. */
        preference: isPreference(theme) ? theme : undefined,
        /** Dark unless the resolved theme is explicitly light (SSR/first render is dark). */
        isDark: resolvedTheme !== "light",
        setPreference: setTheme as (next: ThemePreference) => void,
    };
}
