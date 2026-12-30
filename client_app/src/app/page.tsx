import { ArrowRight, Check, Eye, KeyRound, Layers, Route, Shuffle, Zap } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ClientChain } from "@/components/modules/tomlTypes";
import { LoadConfig } from "@/lib/config/config";

const DOCS_URL = "https://docs.cogwheel.zone/spectra-portal";
const REPO_URL = "https://github.com/Cogwheel-Validator/spectra-portal";

const card = "surface-glow border border-base-content/10 rounded-2xl";
const sectionH2 = "text-3xl lg:text-4xl font-semibold leading-tight text-base-content";
/* Secondary links stay neutral so orange is left to the primary action. */
const quietLink =
    "self-start font-semibold text-base-content underline underline-offset-4 decoration-base-content/30 hover:decoration-primary transition-colors";

const FAQ: [string, string][] = [
    [
        "What happens if a transfer times out?",
        "Every IBC packet has a timeout. If the destination chain does not receive it in time, the tokens are refunded to your source address. How long the refund takes depends on the chains involved, their IBC relayers and the timeout settings.",
    ],
    [
        "Does the portal ever hold my funds?",
        "No. The portal never holds your keys or funds: it builds standard IBC messages and your wallet signs them. Smart swaps pass through an on-chain swap contract that holds tokens only while the swap runs and refunds them if it fails. Manual transfers touch no contract.",
    ],
    [
        "When should I use Smart instead of Manual?",
        "Both follow the route Pathfinder plans. Smart runs it for you from as few signed transactions as the chains allow, a bit like an auto mode. Manual has you sign, and pay the fees for, each transfer between chains, so you can check or stop after any of them.",
    ],
    [
        "How does Smart transfer work?",
        "Smart transfers use Packet Forwarding Middleware (PFM), a chain module that passes tokens on to the next chain automatically, and IBC memos, which carry instructions such as a swap on Osmosis. Together they let one signed transfer cross several chains.",
    ],
];

function ChainLogo({
    src,
    alt,
    size,
    loading = "lazy",
}: {
    src?: string;
    alt: string;
    size: number;
    loading?: "lazy" | "eager";
}) {
    return (
        <Image
            src={src || "/unknown.jpg"}
            alt={alt}
            width={size}
            height={size}
            loading={loading}
            className="chain-logo rounded-full object-cover shrink-0"
            style={{ width: size, height: size }}
        />
    );
}

function Check14() {
    return <Check className="size-3.5 text-success" strokeWidth={2.8} aria-hidden="true" />;
}

function plural(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
}

/* ---------- demo route ---------- */

/**
 * The example route shown in the hero and the "how it works" visuals.
 *
 * The curated ATONE → Osmosis → USDC on Injective example is used when those
 * chains are configured. A self-hosted portal with a different chain list gets
 * a route built from its own chains, with token symbols from its config and no
 * invented amounts. Fewer than three chains means there is no route to show.
 */
type DemoRoute = {
    from: ClientChain;
    via: ClientChain;
    to: ClientChain;
    curated: boolean;
    fromSymbol: string;
    toSymbol: string;
};

function pick(chains: ClientChain[], id: string): ClientChain | undefined {
    return chains.find((c) => c.id.startsWith(id));
}

function firstSymbol(c: ClientChain): string {
    return c.native_tokens[0]?.symbol ?? c.ibc_tokens[0]?.symbol ?? "";
}

function demoRoute(chains: ClientChain[]): DemoRoute | null {
    const a = pick(chains, "atomone");
    const o = pick(chains, "osmosis");
    const i = pick(chains, "injective");
    if (a && o && i) {
        return {
            from: a,
            via: o,
            to: i,
            curated: true,
            fromSymbol: "ATONE",
            toSymbol: "USDC",
        };
    }
    // Fallback for other chain lists: a real two-hop path through the best-connected chain.
    const via =
        o ?? [...chains].sort((x, y) => y.connected_chains.length - x.connected_chains.length)[0];
    const neighbours = chains.filter(
        (c) => c !== via && via?.connected_chains.some((cc) => cc.id === c.id),
    );
    const [from, to] = neighbours;
    if (!via || !from || !to) return null;
    return {
        from,
        via,
        to,
        curated: false,
        fromSymbol: firstSymbol(from),
        toSymbol: firstSymbol(to),
    };
}

/** Denom of the first token with this symbol on a chain, preferring IBC denoms. */
function denomFor(c: ClientChain, symbol: string): string | undefined {
    const tokens = [...c.ibc_tokens, ...c.native_tokens].filter((t) => t.symbol === symbol);
    return (tokens.find((t) => t.denom.startsWith("ibc/")) ?? tokens[0])?.denom;
}

/** /transfer pre-filled with the example route; no amount, so nothing is invented. */
function routeHref(demo: DemoRoute): string {
    const q = new URLSearchParams({ from_chain: demo.from.id, to_chain: demo.to.id });
    const send = denomFor(demo.from, demo.fromSymbol);
    const receive = denomFor(demo.to, demo.toSymbol);
    if (send) q.set("send_asset", send);
    if (receive) q.set("receive_asset", receive);
    return `/transfer?${q.toString()}`;
}

export default async function Home() {
    const config = await LoadConfig("toml");
    const chains: ClientChain[] = config?.config.chains ?? [];
    const demo = demoRoute(chains);

    return (
        <div className="flex flex-col pb-24">
            {/* HERO */}
            <section className="relative overflow-hidden px-6 sm:px-10 lg:px-18 pt-14 lg:pt-20 pb-14 lg:pb-18">
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                        background:
                            "radial-gradient(700px 420px at 78% 40%, color-mix(in oklab, var(--color-primary) 14%, transparent), transparent 70%)",
                    }}
                />
                <div
                    className={`relative max-w-6xl mx-auto grid grid-cols-[minmax(0,1fr)] gap-10 lg:gap-14 items-center ${
                        demo ? "lg:grid-cols-[minmax(0,1fr)_520px]" : ""
                    }`}
                >
                    <div className="flex flex-col gap-5">
                        <h1 className="text-4xl lg:text-5xl font-semibold leading-[1.08] tracking-tight text-base-content">
                            Move tokens across IBC chains in one route.
                        </h1>
                        <p className="max-w-[56ch] text-base lg:text-lg leading-relaxed text-base-content/70">
                            The Spectra Portal sends your assets between chains over the
                            Inter-Blockchain Communication protocol. If you want a different token
                            when it arrives, Spectra&apos;s Pathfinder finds the route, swaps along
                            the way and tracks every hop until it lands.
                        </p>
                        <div className="flex flex-wrap gap-3 mt-1">
                            <Link
                                href="/transfer"
                                className="cta-primary h-12 inline-flex items-center gap-2.5 px-6 rounded-xl font-semibold no-underline"
                            >
                                Transfer assets <ArrowRight className="size-4" />
                            </Link>
                            <a
                                href="#how"
                                className="h-12 inline-flex items-center px-5 rounded-xl border border-base-content/20 text-base-content font-semibold no-underline hover:bg-base-content/5 transition-colors"
                            >
                                How it works
                            </a>
                        </div>
                        <ul className="list-none m-0 ml-0 mb-0 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-base-content/70">
                            {[
                                "Every transfer is signed in your wallet",
                                "See what arrives before you sign",
                            ].map((t) => (
                                <li key={t} className="flex items-center gap-2">
                                    <Check14 />
                                    {t}
                                </li>
                            ))}
                        </ul>
                    </div>

                    {demo && <RoutePreview demo={demo} />}
                </div>
            </section>

            {/* FEATURE STRIP */}
            <section className="px-6 sm:px-10 lg:px-18">
                <div className="feature-strip">
                    {[
                        {
                            icon: <Layers />,
                            t:
                                chains.length > 0
                                    ? plural(chains.length, "chain", "chains")
                                    : "Supported chains",
                            d:
                                chains.length > 0
                                    ? `${chains
                                          .slice(0, 4)
                                          .map((c) => c.name)
                                          .join(", ")}${chains.length > 4 ? " and more" : ""}`
                                    : "Set by each portal's chain config",
                        },
                        {
                            icon: <Shuffle />,
                            t: "Swap on the way",
                            d: "Send one token, receive another, in a single route",
                        },
                        {
                            icon: <Eye />,
                            t: "Live tracking",
                            d: "Status and tx hash for every hop",
                        },
                        {
                            icon: <KeyRound />,
                            t: "Your keys, your funds",
                            d: "The portal never holds your keys or funds",
                        },
                    ].map((f) => (
                        <div key={f.t} className="feature-cell">
                            <span aria-hidden="true" className="feature-icon">
                                {f.icon}
                            </span>
                            <span className="feature-text">
                                <span className="feature-title">{f.t}</span>
                                <span className="feature-desc">{f.d}</span>
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            {/* HOW IT WORKS */}
            <section id="how" className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24 scroll-mt-20">
                <div className="max-w-6xl mx-auto flex flex-col gap-8">
                    <div className="flex flex-col gap-3 max-w-2xl">
                        <h2 className={sectionH2}>From one chain to another in three steps</h2>
                        <p className="text-base-content/70 leading-relaxed">
                            The portal builds standard IBC messages and your wallet signs them.
                        </p>
                    </div>
                    <ol className="list-none m-0 ml-0 mb-0 grid md:grid-cols-3 gap-5">
                        <StepCard
                            n="01"
                            title="Connect your wallet"
                            body="Approve the portal in Keplr, Leap or Cosmostation, with a Ledger if you use one. It only asks for the chains your route touches."
                            visual={demo && <ConnectVisual demo={demo} />}
                        />
                        <StepCard
                            n="02"
                            title="Pick chains and tokens"
                            body="Choose where the tokens come from and where they should land. Pathfinder shows the route, time and what you'll receive before you sign."
                            visual={demo && <PickVisual demo={demo} />}
                        />
                        <StepCard
                            n="03"
                            title="Sign and watch it land"
                            body="Each hop shows its status and transaction hash. If a hop times out, IBC refunds the tokens to your source address."
                            visual={demo && <TrackVisual demo={demo} />}
                        />
                    </ol>
                </div>
            </section>

            {/* MODES */}
            <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                <div className="mode-wrap">
                    <div className="flex flex-col gap-3 max-w-2xl">
                        <h2 className={sectionH2}>Two ways to send</h2>
                        <p className="text-base-content/70 leading-relaxed">
                            Both follow the route Pathfinder plans; they differ in who signs each
                            hop. The portal never holds your keys or funds. Smart swaps pass through
                            an on-chain swap contract only while the swap runs, and it refunds the
                            tokens if the swap fails.
                        </p>
                    </div>
                    <div className="mode-grid">
                        <article className="mode-card mode-card--smart">
                            <div className="mode-head">
                                <span aria-hidden="true" className="mode-icon">
                                    <Zap />
                                </span>
                                <div className="mode-title">
                                    <h3 className="mode-name">Smart</h3>
                                    <span className="mode-sub">
                                        Pathfinder&apos;s route, with the fewest signatures the
                                        chains allow
                                    </span>
                                </div>
                            </div>
                            <dl className="mode-facts">
                                <div>
                                    <dt>Route</dt>
                                    <dd>
                                        Planned by Pathfinder, with swaps on Osmosis when the token
                                        you want differs
                                    </dd>
                                </div>
                                <div>
                                    <dt>Signatures</dt>
                                    <dd>As few as the chains allow</dd>
                                </div>
                                <div>
                                    <dt>Fee tokens</dt>
                                    <dd>Only on the chain you send from</dd>
                                </div>
                                <div>
                                    <dt>While it runs</dt>
                                    <dd>Runs as one route, with a minimum received on swaps</dd>
                                </div>
                            </dl>
                            <p className="mode-use">
                                <strong>Best for:</strong> the quickest route with the fewest
                                signatures
                            </p>
                        </article>
                        <article className="mode-card mode-card--manual">
                            <div className="mode-head">
                                <span aria-hidden="true" className="mode-icon">
                                    <Route />
                                </span>
                                <div className="mode-title">
                                    <h3 className="mode-name">Manual</h3>
                                    <span className="mode-sub">
                                        Same route, you sign every step
                                    </span>
                                </div>
                            </div>
                            <dl className="mode-facts">
                                <div>
                                    <dt>Route</dt>
                                    <dd>Planned by Pathfinder, the same as Smart</dd>
                                </div>
                                <div>
                                    <dt>Signatures</dt>
                                    <dd>One for each transfer between chains</dd>
                                </div>
                                <div>
                                    <dt>Fee tokens</dt>
                                    <dd>On every chain you send from</dd>
                                </div>
                                <div>
                                    <dt>While it runs</dt>
                                    <dd>
                                        Waits for you to sign each hop, so you can stop after any of
                                        them
                                    </dd>
                                </div>
                            </dl>
                            <p className="mode-use">
                                <strong>Best for:</strong> checking and signing every hop yourself
                            </p>
                        </article>
                    </div>
                </div>
            </section>

            {/* CHAINS */}
            {chains.length > 0 && (
                <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                    <div className="max-w-6xl mx-auto flex flex-col gap-8">
                        <h2 className={sectionH2}>Supported chains</h2>
                        <ul className="list-none m-0 ml-0 mb-0 grid grid-cols-2 md:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2 sm:gap-3">
                            {chains.map((c) => (
                                <li key={c.id} className="min-w-0">
                                    <Link
                                        href={`/transfer?from_chain=${encodeURIComponent(c.id)}`}
                                        className={`${card} chain-card p-3 sm:p-4 flex items-center gap-3 rounded-xl min-w-0 no-underline text-base-content`}
                                        aria-label={`Send from ${c.name}`}
                                    >
                                        <ChainLogo src={c.chain_logo} alt="" size={36} />
                                        <span className="flex flex-col min-w-0">
                                            <span
                                                className="font-semibold text-sm truncate"
                                                title={c.name}
                                            >
                                                {c.name}
                                            </span>
                                            <span
                                                className="hidden sm:block font-mono text-xs text-base-content/70 truncate"
                                                title={c.id}
                                            >
                                                {c.id}
                                            </span>
                                            <span className="text-xs text-base-content/70">
                                                {plural(
                                                    c.native_tokens.length + c.ibc_tokens.length,
                                                    "asset",
                                                    "assets",
                                                )}
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            )}

            {/* PATHFINDER */}
            <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                <div
                    className={`${card} max-w-6xl mx-auto p-6 sm:p-8 lg:p-10 grid gap-8 items-center ${
                        demo ? "md:grid-cols-2" : ""
                    }`}
                >
                    <div className="flex flex-col gap-3">
                        <h2 className={sectionH2}>The route is worked out for you</h2>
                        <p className="text-base-content/70 leading-relaxed">
                            Pathfinder is Spectra&apos;s routing engine. It reads the IBC channel
                            graph and pool liquidity, then picks the path that gets the most of the
                            token you want to the chain you want.
                        </p>
                        <Link
                            href={DOCS_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            prefetch={false}
                            className={quietLink}
                        >
                            Read about Pathfinder ↗
                        </Link>
                    </div>
                    {demo && <RouteChoices chains={chains} demo={demo} />}
                </div>
            </section>

            {/* OPEN SOURCE */}
            <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                <div className="max-w-6xl mx-auto grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8 lg:gap-12 items-center">
                    <div className="flex flex-col gap-3">
                        <h2 className={sectionH2}>Open source, every part of it</h2>
                        <p className="max-w-[52ch] text-base-content/70 leading-relaxed">
                            The interface, the Pathfinder routing server and the config manager are
                            all published under AGPL-3.0. You can read how a route is chosen, run
                            your own portal, or propose a new chain through a GitHub issue.
                        </p>
                        <Link
                            href={REPO_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            prefetch={false}
                            className={quietLink}
                        >
                            Check the official repo ↗
                        </Link>
                    </div>
                    <ul className="list-none m-0 ml-0 mb-0 bg-base-300 border border-base-content/10 rounded-xl divide-y divide-base-content/10">
                        {[
                            [
                                "client_app/",
                                "This interface. Builds the messages your wallet signs.",
                            ],
                            [
                                "pathfinder/",
                                "The routing server. Finds paths across IBC channels and quotes swaps on Osmosis.",
                            ],
                            [
                                "config_manager/",
                                "Checks each chain's endpoints and channels before it is listed.",
                            ],
                            [
                                "signer/",
                                "Lets AI agents plan routes through the Pathfinder MCP server, then opens a window where you review and sign.",
                            ],
                        ].map(([path, role]) => (
                            <li key={path} className="px-5 py-4 flex flex-col gap-1">
                                <span className="font-mono text-sm font-semibold text-base-content">
                                    {path}
                                </span>
                                <span className="text-sm leading-relaxed text-base-content/70">
                                    {role}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            {/* FAQ */}
            <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                <div className="max-w-3xl mx-auto flex flex-col gap-8">
                    <div className="flex flex-col gap-3">
                        <h2 className={sectionH2}>Common questions</h2>
                        <p className="text-base-content/70">
                            More in the{" "}
                            <Link
                                href={DOCS_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                prefetch={false}
                                className="text-base-content underline underline-offset-4 decoration-base-content/30 hover:decoration-primary"
                            >
                                docs
                            </Link>
                            .
                        </p>
                    </div>
                    <div className="flex flex-col gap-2.5">
                        {FAQ.map(([q, a]) => (
                            <details
                                key={q}
                                className={`${card} group rounded-xl px-5 py-4 open:border-base-content/25`}
                            >
                                <summary className="flex items-center justify-between gap-4 cursor-pointer list-none font-semibold text-[15px] [&::-webkit-details-marker]:hidden">
                                    {q}
                                    <span
                                        aria-hidden="true"
                                        className="text-base-content/60 text-xl leading-none transition-transform group-open:rotate-45"
                                    >
                                        +
                                    </span>
                                </summary>
                                <p className="mt-3 text-[15px] leading-relaxed text-base-content/75">
                                    {a}
                                </p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="px-6 sm:px-10 lg:px-18 pt-20 lg:pt-24">
                <div
                    className={`${card} max-w-6xl mx-auto p-8 lg:p-10 flex flex-wrap items-center justify-between gap-6`}
                >
                    <div className="flex flex-col gap-1.5">
                        <h2 className="text-2xl lg:text-3xl font-semibold">
                            Ready to move your assets?
                        </h2>
                        <p className="text-base-content/70">
                            Connect a wallet, pick a route and see what arrives before you sign.
                        </p>
                    </div>
                    <Link
                        href="/transfer"
                        className="cta-primary h-12 inline-flex items-center gap-2.5 px-6 rounded-xl font-semibold no-underline"
                    >
                        Transfer assets <ArrowRight className="size-4" />
                    </Link>
                </div>
            </section>
        </div>
    );
}

// ---------- pieces ----------

function RoutePreview({ demo }: { demo: DemoRoute }) {
    const nodes = [
        {
            c: demo.from,
            sub: demo.curated ? "250 ATONE" : demo.fromSymbol,
            ring: "border-success",
        },
        {
            c: demo.via,
            sub: demo.curated ? "Swap → USDC" : "Via",
            ring: "border-primary shadow-[0_0_0_5px_color-mix(in_oklab,var(--color-primary)_14%,transparent)]",
        },
        {
            c: demo.to,
            sub: demo.curated ? "≈ 104.68 USDC" : demo.toSymbol,
            ring: "border-base-content/20",
        },
    ];
    return (
        <div className="relative min-w-0">
            <div className="bg-base-100 border border-base-content/10 rounded-2xl shadow-2xl shadow-black/25 p-4 sm:p-6 flex flex-col gap-5">
                <span className="font-mono text-xs tracking-widest text-base-content/80">
                    ROUTE PREVIEW
                </span>
                <div className="flex items-start">
                    {nodes.map((n, i) => (
                        <div key={n.c.id} className="contents">
                            {i > 0 && (
                                <div className="flex-1 flex flex-col items-center gap-1.5 pt-3.5 min-w-4 sm:min-w-8">
                                    <span className="font-mono text-[11px] text-base-content/70">
                                        IBC
                                    </span>
                                    <div className="relative w-full h-0.5 bg-base-content/15 rounded">
                                        <span
                                            className="absolute -top-0.75 size-2 rounded-full bg-primary"
                                            style={{
                                                boxShadow: "0 0 10px var(--color-primary)",
                                                animation: "spectra-flow 1.8s linear infinite",
                                            }}
                                        />
                                    </div>
                                </div>
                            )}
                            <div className="flex flex-col items-center gap-1.5 w-21 sm:w-26 shrink-0 min-w-0">
                                <span
                                    className={`size-13 rounded-full border-2 p-0.75 flex ${n.ring}`}
                                >
                                    <ChainLogo
                                        src={n.c.chain_logo}
                                        alt=""
                                        size={42}
                                        loading="eager"
                                    />
                                </span>
                                <span
                                    className="max-w-full truncate text-[13px] font-semibold"
                                    title={n.c.name}
                                >
                                    {n.c.name}
                                </span>
                                {n.sub && (
                                    <span className="max-w-full font-mono text-[11px] text-base-content/70 text-center wrap-break-word">
                                        {n.sub}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
                {demo.curated && (
                    <dl className="m-0 grid grid-cols-2 sm:grid-cols-3 gap-px bg-base-content/10 border border-base-content/10 rounded-xl overflow-hidden">
                        {[
                            ["Steps", "3"],
                            ["Est. time", "~1.5 min"],
                            ["Min. received", "103.63 USDC"],
                        ].map(([k, v], i) => (
                            <div
                                key={k}
                                className={`bg-base-300 px-3.5 py-2.5 flex flex-col gap-0.5 ${i === 2 ? "col-span-2 sm:col-span-1" : ""}`}
                            >
                                <dt className="text-xs text-base-content/70">{k}</dt>
                                <dd className="m-0 font-mono text-[13px] font-semibold">{v}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </div>
            <p className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-base-content/70">
                <span>Illustrative route, not a live quote.</span>
                <Link href={routeHref(demo)} className={`${quietLink} text-xs`}>
                    Open this route →
                </Link>
            </p>
        </div>
    );
}

/**
 * Other real paths between the example route's two ends, found in this
 * portal's channel graph (up to three hops, shortest first). They are shown
 * next to the picked route to illustrate that Pathfinder chooses between
 * routes; no amounts are attached because none would be real.
 */
function alternativeRoutes(chains: ClientChain[], demo: DemoRoute, limit = 2): ClientChain[][] {
    const byId = new Map(chains.map((c) => [c.id, c]));
    const picked = [demo.from.id, demo.via.id, demo.to.id].join(">");
    const found: ClientChain[][] = [];
    const walk = (path: ClientChain[]) => {
        const last = path[path.length - 1];
        if (last === demo.to) {
            if (path.map((c) => c.id).join(">") !== picked) found.push(path);
            return;
        }
        if (path.length > 3) return;
        for (const cc of last.connected_chains) {
            const next = byId.get(cc.id);
            if (next && !path.includes(next)) walk([...path, next]);
        }
    };
    walk([demo.from]);
    return found
        .sort(
            (a, b) =>
                a.length - b.length ||
                a
                    .map((c) => c.name)
                    .join()
                    .localeCompare(b.map((c) => c.name).join()),
        )
        .slice(0, limit);
}

function RouteChoices({ chains, demo }: { chains: ClientChain[]; demo: DemoRoute }) {
    const picked = [demo.from, demo.via, demo.to];
    const rows = [
        { path: picked, isPicked: true },
        ...alternativeRoutes(chains, demo).map((path) => ({ path, isPicked: false })),
    ];
    return (
        <figure className="route-choices">
            <ol className="route-choices-list">
                {rows.map(({ path, isPicked }) => {
                    const hops = plural(path.length - 1, "hop", "hops");
                    const names = path.map((c) => c.name).join(" → ");
                    return (
                        <li
                            key={path.map((c) => c.id).join(">")}
                            className={`route-choice ${isPicked ? "route-choice--picked" : ""}`}
                        >
                            <span className="route-body">
                                <span className="route-path" aria-hidden="true">
                                    {path.map((c, i) => (
                                        <span key={c.id} className="route-stop">
                                            {i > 0 && <span className="route-link" />}
                                            <ChainLogo src={c.chain_logo} alt="" size={30} />
                                        </span>
                                    ))}
                                </span>
                                <span className="route-names">{names}</span>
                            </span>
                            <span className="route-meta">
                                {isPicked && (
                                    <Check
                                        aria-hidden="true"
                                        className="size-3.5"
                                        strokeWidth={2.8}
                                    />
                                )}
                                {isPicked ? `${hops} · Picked` : hops}
                            </span>
                        </li>
                    );
                })}
            </ol>
            <figcaption className="route-choices-caption">
                {rows.length > 1
                    ? `Illustrative: other paths from ${demo.from.name} to ${demo.to.name} over this portal's IBC channels. Today Pathfinder uses one route.`
                    : `Illustrative: a route from ${demo.from.name} to ${demo.to.name}.`}
            </figcaption>
        </figure>
    );
}

function StepCard({
    n,
    title,
    body,
    visual,
}: {
    n: string;
    title: string;
    body: string;
    visual: ReactNode;
}) {
    return (
        <li className={`${card} overflow-hidden flex flex-col`}>
            {visual && (
                <div
                    aria-hidden="true"
                    className="h-48 bg-base-300 border-b border-base-content/10 flex items-center justify-center px-4"
                >
                    {visual}
                </div>
            )}
            <div className="p-5 pb-6 flex flex-col gap-2">
                <span className="font-mono text-xs font-semibold text-base-content/70">{n}</span>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-sm leading-relaxed text-base-content/70">{body}</p>
            </div>
        </li>
    );
}

const mini = "bg-base-100 border border-base-content/10 rounded-xl shadow-lg shadow-black/10";

function ConnectVisual({ demo }: { demo: DemoRoute }) {
    return (
        <div className={`${mini} w-full max-w-68 p-3 flex flex-col gap-2`}>
            <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="size-2 rounded-full bg-success" /> Wallet connected
            </div>
            {[demo.from, demo.via].map((c) => (
                <div
                    key={c.id}
                    className="flex items-center gap-2 px-2 py-1.5 bg-base-300 rounded-lg min-w-0"
                >
                    <ChainLogo src={c.chain_logo} alt="" size={20} />
                    <span className="text-xs font-semibold truncate">{c.name}</span>
                    <span className="flex-1" />
                    <Check className="size-3.5 shrink-0 text-success" />
                </div>
            ))}
            <div className="flex items-center gap-2 px-2 py-1.5 border border-dashed border-base-content/30 rounded-lg min-w-0">
                <ChainLogo src={demo.to.chain_logo} alt="" size={20} />
                <span className="text-xs font-semibold text-base-content/75 truncate">
                    + Add {demo.to.name}
                </span>
            </div>
        </div>
    );
}

function PickVisual({ demo }: { demo: DemoRoute }) {
    const pane = (label: string, c: ClientChain, amt: string) => (
        <div className={`${mini} px-3 py-2.5 flex flex-col gap-1.5`}>
            <span className="font-mono text-[11px] tracking-widest text-base-content/70">
                {label}
            </span>
            <span className="flex items-center gap-2 min-w-0">
                <ChainLogo src={c.chain_logo} alt="" size={18} />
                <span className="text-xs font-semibold truncate">{c.name}</span>
                <span className="flex-1" />
                <span className="font-mono text-xs shrink-0">{amt}</span>
            </span>
        </div>
    );
    return (
        <div className="w-full max-w-68 flex flex-col gap-1.5">
            {pane("FROM", demo.from, demo.curated ? "250 ATONE" : demo.fromSymbol)}
            {pane("TO", demo.to, demo.curated ? "≈104.68 USDC" : demo.toSymbol)}
        </div>
    );
}

function TrackVisual({ demo }: { demo: DemoRoute }) {
    const row = (label: string, state: "done" | "active", last?: boolean) => (
        <div
            className={`flex items-center gap-2.5 py-2 min-w-0 ${last ? "" : "border-b border-base-content/10"}`}
        >
            {state === "done" ? (
                <span className="size-4.5 shrink-0 rounded-full bg-success flex items-center justify-center">
                    <Check className="size-2.5 text-success-content" strokeWidth={4} />
                </span>
            ) : (
                <span className="size-3.5 mx-0.5 shrink-0 rounded-full border-2 border-base-content/15 border-t-primary animate-spin" />
            )}
            <span className="text-xs font-semibold truncate">{label}</span>
            <span className="flex-1" />
            <span className="font-mono text-[11px] shrink-0 text-base-content/70">
                {state === "done" ? "Completed" : "Relaying"}
            </span>
        </div>
    );
    const swap =
        demo.fromSymbol && demo.toSymbol
            ? `Swap ${demo.fromSymbol} → ${demo.toSymbol}`
            : `Swap on ${demo.via.name}`;
    return (
        <div className={`${mini} w-full max-w-68 px-3 py-1.5`}>
            {row(`${demo.from.id} → ${demo.via.id}`, "done")}
            {row(swap, "done")}
            {row(`${demo.via.id} → ${demo.to.id}`, "active", true)}
        </div>
    );
}
