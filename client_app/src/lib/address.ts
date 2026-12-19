import { fromBech32 } from "@cosmjs/encoding";

/**
 * Checks that `address` is a valid bech32 account address for a chain with the
 * given prefix. Returns an error message, or null when valid.
 */
export function validateRecipientAddress(address: string, bech32Prefix: string): string | null {
    if (!address) return "Enter a recipient address";
    try {
        const decoded = fromBech32(address);
        if (decoded.prefix !== bech32Prefix) {
            return `Address must start with "${bech32Prefix}1…" for this chain`;
        }
        return null;
    } catch {
        return "Not a valid address (checksum failed)";
    }
}

export function shortAddress(addr: string): string {
    return addr.length > 16 ? `${addr.slice(0, 8)}…${addr.slice(-4)}` : addr;
}
