import { LoadConfig } from "@/lib/config/config";
import TransferPageClient from "../../components/ui/send/TransferPageClient";

interface TransferPageProps {
    searchParams: Promise<{
        from_chain: string;
        to_chain: string;
        send_asset: string;
        receive_asset: string;
        amount: string;
    }>;
}

export default async function TransferPage(props: TransferPageProps) {
    const searchParams = await props.searchParams;
    const config = await LoadConfig("toml");

    const pathfinderUrl = process.env.NEXT_PUBLIC_PATHFINDER_RPC_URL || "http://localhost:8080";

    if (!config) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-error">Configuration Error</h1>
                    <p className="text-base-content/60 mt-2">Failed to load chain configuration.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 bg-ambient px-4 sm:px-6 lg:px-10 pt-6 lg:pt-8 pb-16">
            <TransferPageClient
                config={config.config}
                initialSendChain={searchParams.from_chain}
                initialReceiveChain={searchParams.to_chain}
                initialSendToken={searchParams.send_asset}
                initialReceiveToken={searchParams.receive_asset}
                initialAmount={searchParams.amount}
                pathfinderUrl={pathfinderUrl}
            />
        </div>
    );
}
