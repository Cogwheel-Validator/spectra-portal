import Link from "next/link";
import type { JSX } from "react";
import { FaGlobe, FaSquareGithub, FaSquareXTwitter } from "react-icons/fa6";
import { ThemedImage } from "../common/themedImage";

const legal = [
    { label: "Terms of Use", href: "https://cogwheel.zone/terms-of-use-2" },
    { label: "Privacy Policy", href: "https://cogwheel.zone/privacy-policy-3" },
    {
        label: "License",
        href: "https://github.com/Cogwheel-Validator/spectra-portal/blob/main/LICENSE",
    },
];

const social = [
    { label: "Follow us on X", href: "https://x.com/cogwheel_val", Icon: FaSquareXTwitter },
    {
        label: "Portal repo",
        href: "https://github.com/Cogwheel-Validator/spectra-portal",
        Icon: FaSquareGithub,
    },
    { label: "Visit our website", href: "https://cogwheel.zone", Icon: FaGlobe },
];

export default function FooterInterface(): JSX.Element {
    const year = new Date().getFullYear();
    return (
        <footer className="bg-base-300 border-t border-base-content/10 px-4 sm:px-8 py-6">
            <div className="max-w-6xl mx-auto flex flex-col gap-5">
                <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-base-content/70">Developed by</span>
                        <Link
                            href="https://cogwheel.zone"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:opacity-80 transition-opacity"
                        >
                            <ThemedImage
                                darkSrc="/cogwheel-logo.png"
                                lightSrc="/cogwheel-logo-light.png"
                                alt="Cogwheel"
                                width={512}
                                height={113}
                                className="w-32"
                            />
                        </Link>
                    </div>
                    <div className="flex items-center gap-4">
                        {social.map(({ label, href, Icon }) => (
                            <Link
                                key={label}
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={label}
                                title={label}
                                className="text-base-content/70 hover:text-primary transition-colors"
                            >
                                <Icon className="size-7" />
                            </Link>
                        ))}
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="text-sm text-base-content/70">Powered by</span>
                        <Link
                            href="https://docs.cogwheel.zone/spectra-portal"
                            target="_blank"
                            rel="noopener noreferrer"
                            prefetch={false}
                            className="hover:opacity-80 transition-opacity"
                        >
                            <ThemedImage
                                darkSrc="/pathfinder.png"
                                lightSrc="/pathfinder-light.png"
                                alt="Spectra Pathfinder"
                                width={2000}
                                height={500}
                                className="w-32"
                            />
                        </Link>
                    </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px] text-base-content/70">
                    <span>© {year} Cogwheel Validator</span>
                    {legal.map((l) => (
                        <Link
                            key={l.label}
                            href={l.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[13px] underline hover:text-base-content"
                        >
                            {l.label}
                        </Link>
                    ))}
                </div>
            </div>
        </footer>
    );
}
