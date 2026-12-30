import { AlertTriangle, TrendingDown } from "lucide-react";
import type { JSX } from "react";
import type { FindPathResponse } from "@/lib/generated/pathfinder/v2beta/pathfinder_v2beta_find_path_pb";

/**
 * Price impact comes straight from the Pathfinder swap quote (a negative
 * fraction means the pool pays out less than the spot price). There are no USD
 * prices in the portal, so this is the only value signal shown to the user.
 */
export type ImpactLevel = "none" | "low" | "medium" | "high";

/** Impact at or above this (in %) must be acknowledged before the transfer can start. */
export const HIGH_IMPACT_PCT = 3;
/** Impact at or above this (in %) is medium. */
const MEDIUM_IMPACT_PCT = 1;
/** The scale is linear from 0% up to this; anything above sits at its end. */
const SCALE_MAX_PCT = 6;

/** Position of an impact (in %) on the scale, as a CSS percentage. */
export function scalePosition(pct: number): string {
    return `${(Math.min(pct, SCALE_MAX_PCT) / SCALE_MAX_PCT) * 100}%`;
}

const mediumMark = scalePosition(MEDIUM_IMPACT_PCT);
const highMark = scalePosition(HIGH_IMPACT_PCT);
const SCALE_BACKGROUND = `linear-gradient(90deg, var(--color-success) 0 ${mediumMark}, var(--color-warning) ${mediumMark} ${highMark}, var(--color-error) ${highMark} 100%)`;

export interface ImpactInfo {
    /** absolute impact in percent, e.g. 1.25 */
    pct: number;
    level: ImpactLevel;
    label: string;
    text: string;
}

export function getImpact(priceImpactFraction: number): ImpactInfo {
    const pct = Math.abs(priceImpactFraction) * 100;
    if (pct < 0.01) {
        return {
            pct,
            level: "none",
            label: "Negligible",
            text: "The swap barely moves the pool price.",
        };
    }
    if (pct < MEDIUM_IMPACT_PCT) {
        return {
            pct,
            level: "low",
            label: "Low",
            text: "Small effect on the pool price. You receive close to the quoted rate.",
        };
    }
    if (pct < HIGH_IMPACT_PCT) {
        return {
            pct,
            level: "medium",
            label: "Medium",
            text: "This swap moves the pool price noticeably. A smaller amount would get a better rate.",
        };
    }
    return {
        pct,
        level: "high",
        label: "High",
        text: "This swap is large for the pool and you will get a much worse rate than the spot price. Consider sending a smaller amount.",
    };
}

/** Price impact of a quote, or null when it involves no swap. */
export function getResponseImpact(response: FindPathResponse | null): ImpactInfo | null {
    if (!response?.success || response.route.case !== "brokerSwap") return null;
    return getImpact(Number.parseFloat(response.route.value.swap?.priceImpact ?? "0"));
}

export const impactStyles: Record<
    ImpactLevel,
    { text: string; pill: string; box: string; marker: string }
> = {
    none: {
        text: "text-success",
        pill: "text-success bg-success/10 border-success/30",
        box: "bg-success/5 border-success/25",
        marker: "bg-success",
    },
    low: {
        text: "text-success",
        pill: "text-success bg-success/10 border-success/30",
        box: "bg-success/5 border-success/25",
        marker: "bg-success",
    },
    medium: {
        text: "text-warning",
        pill: "text-warning bg-warning/10 border-warning/35",
        box: "bg-warning/5 border-warning/30",
        marker: "bg-warning",
    },
    high: {
        text: "text-error",
        pill: "text-error bg-error/10 border-error/35",
        box: "bg-error/5 border-error/35",
        marker: "bg-error",
    },
};

function Pill({ impact }: { impact: ImpactInfo }) {
    return (
        <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${impactStyles[impact.level].pill}`}
        >
            {impact.label}
        </span>
    );
}

/** One-line impact readout used under "You receive". */
export function PriceImpactInline({ impact }: { impact: ImpactInfo }): JSX.Element {
    const s = impactStyles[impact.level];
    return (
        <div className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border ${s.box}`}>
            <TrendingDown className={`size-3.75 ${s.text}`} strokeWidth={2.2} />
            <span className="text-xs font-medium">Price impact</span>
            <span className={`font-mono text-xs font-bold ${s.text}`}>
                {impact.pct < 0.01 ? "<0.01" : impact.pct.toFixed(2)}%
            </span>
            <Pill impact={impact} />
        </div>
    );
}

/** Graded panel for the route card: big number, 0-6%+ scale and a plain-language note. */
export function PriceImpactPanel({
    impact,
    rate,
    minReceived,
    acknowledged,
    onAcknowledge,
}: {
    impact: ImpactInfo;
    rate?: string;
    minReceived?: string;
    acknowledged: boolean;
    onAcknowledge: (v: boolean) => void;
}): JSX.Element {
    const s = impactStyles[impact.level];
    return (
        <div className={`mx-5 mb-4 p-4 rounded-xl border flex flex-col gap-3 ${s.box}`}>
            <div className="flex items-center gap-4 flex-wrap">
                <span
                    className={`size-10 rounded-[10px] flex items-center justify-center bg-base-100 border border-base-content/10 ${s.text}`}
                >
                    {impact.level === "high" ? (
                        <AlertTriangle className="size-5" strokeWidth={2.2} />
                    ) : (
                        <TrendingDown className="size-5" strokeWidth={2.2} />
                    )}
                </span>
                <span className="flex flex-col gap-0.5">
                    <span className="font-mono text-[11px] tracking-widest text-base-content/60">
                        PRICE IMPACT
                    </span>
                    <span className="flex items-center gap-2.5">
                        <span className={`font-mono text-2xl font-bold ${s.text}`}>
                            {impact.pct < 0.01 ? "<0.01" : impact.pct.toFixed(2)}%
                        </span>
                        <Pill impact={impact} />
                    </span>
                </span>
                <div className="flex-1" />
                <div aria-hidden="true" className="flex flex-col gap-1.5 w-full sm:w-55">
                    <div
                        className="relative h-2 rounded opacity-85"
                        style={{ background: SCALE_BACKGROUND }}
                    >
                        <span
                            className="absolute -top-1 w-1.5 h-4 rounded-sm bg-base-content border-2 border-base-100"
                            style={{
                                left: scalePosition(impact.pct),
                                transform: "translateX(-50%)",
                            }}
                        />
                    </div>
                    <div className="relative h-4 font-mono text-[10.5px] text-base-content/55">
                        <span className="absolute left-0">0%</span>
                        <span className="absolute -translate-x-1/2" style={{ left: mediumMark }}>
                            {MEDIUM_IMPACT_PCT}%
                        </span>
                        <span className="absolute -translate-x-1/2" style={{ left: highMark }}>
                            {HIGH_IMPACT_PCT}%
                        </span>
                        <span className="absolute right-0">{SCALE_MAX_PCT}%+</span>
                    </div>
                </div>
            </div>
            <p className="text-[13.5px] leading-relaxed text-base-content">{impact.text}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-base-content/65">
                {rate && (
                    <span>
                        Rate <span className="font-mono text-base-content">{rate}</span>
                    </span>
                )}
                {minReceived && (
                    <span>
                        Minimum received{" "}
                        <span className="font-mono text-base-content">{minReceived}</span>
                    </span>
                )}
                <span>Quote from Pathfinder</span>
            </div>
            {impact.level === "high" && (
                <label className="flex items-center gap-2.5 cursor-pointer text-[13px] font-medium text-error">
                    <input
                        type="checkbox"
                        className="checkbox checkbox-error checkbox-sm"
                        checked={acknowledged}
                        onChange={(e) => onAcknowledge(e.target.checked)}
                    />
                    I understand I will receive much less than the market rate.
                </label>
            )}
        </div>
    );
}
