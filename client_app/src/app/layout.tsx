import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import FooterInterface from "@/components/ui/footer/footerInterface";
import AppHeader from "@/components/ui/header/appHeader";
import { TanstackProvider } from "@/context/tanstackProvider";
import { WalletProvider } from "@/context/walletContext";
import { ThemeProvider } from "@/lib/theme/ThemeProvider";

const plexSans = IBM_Plex_Sans({
    variable: "--font-plex-sans",
    subsets: ["latin"],
    display: "swap",
    weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
    variable: "--font-plex-mono",
    subsets: ["latin"],
    display: "swap",
    weight: ["400", "500", "600"],
});

const url = new URL("https://portal.thespectra.io");
const title = "Spectra Portal - Transfer Asset Across Blockchains";
const description =
    "Spectra Portal is a web application that provides an interface for users to send and receive assets across different chains using the Inter Blockchain Communication Protocol.";

export const metadata: Metadata = {
    title: title,
    description: description,
    keywords: [
        "IBC",
        "Inter Blockchain Communication",
        "Spectra",
        "Spectra Portal",
        "Spectra Explorer",
        "Cogwheel Validator",
        "Spectra Pathfinder",
    ],
    authors: [{ name: "Cogwheel Validator", url: "https://cogwheel.zone" }],
    metadataBase: url,
    openGraph: {
        url: url,
        title: title,
        description: description,
        images: [{ url: "/spectraPortalSEO.png" }],
    },
    twitter: {
        card: "summary_large_image",
        title: title,
        images: [{ url: "/spectraPortalSEO.png" }],
    },
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
        },
    },
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html
            lang="en"
            className={`${plexSans.variable} ${plexMono.variable} h-full`}
            suppressHydrationWarning
        >
            <body
                className={`font-sans antialiased min-h-full flex flex-col bg-base-200 text-base-content`}
            >
                <ThemeProvider>
                    <TanstackProvider>
                        <WalletProvider>
                            <AppHeader />
                            <main className="flex-1 flex flex-col">{children}</main>
                            <FooterInterface />
                        </WalletProvider>
                    </TanstackProvider>
                </ThemeProvider>
            </body>
        </html>
    );
}
