import { useMemo } from "react";
import type { AddressSpendableBalanceResponse } from "@/components/modules/cosmosApiData";
import type { ClientToken } from "@/components/modules/tomlTypes";
import { useGetAddressBalance } from "@/lib/apiQueries/fetchApiData";
import { humanToBaseUnits } from "@/lib/utils";

interface UseBalanceValidationReturn {
    tokenBalance: string | null;
    formattedBalance: string | null;
    insufficientBalance: boolean;
    balanceLoading: boolean;
    senderBalance: AddressSpendableBalanceResponse | undefined;
}

export function useBalanceValidation(
    sendChain: string,
    senderAddress: string,
    selectedSendToken: ClientToken | null,
    amount: string,
): UseBalanceValidationReturn {
    const { data: senderBalance, isLoading: balanceLoading } = useGetAddressBalance(
        sendChain,
        senderAddress,
    );

    const tokenBalance = useMemo(() => {
        if (!senderBalance || !selectedSendToken) return null;
        const balance = senderBalance.balances.find((b) => b.denom === selectedSendToken.denom);
        return balance ? balance.amount : "0";
    }, [senderBalance, selectedSendToken]);

    const formattedBalance = useMemo(() => {
        if (!tokenBalance || !selectedSendToken) return null;
        const decimals = selectedSendToken.decimals ?? 6;
        const value = Number(tokenBalance) / 10 ** decimals;
        return value.toLocaleString(undefined, {
            minimumFractionDigits: 0,
            maximumFractionDigits: decimals > 6 ? 6 : decimals,
        });
    }, [tokenBalance, selectedSendToken]);

    const insufficientBalance = useMemo(() => {
        if (!tokenBalance || !amount || !selectedSendToken) return false;
        const decimals = selectedSendToken.decimals ?? 6;
        // Exact conversion: going through a float can round Max above the balance
        const amountInSmallestUnit = BigInt(humanToBaseUnits(amount, decimals));
        const balanceInSmallestUnit = BigInt(tokenBalance);
        return amountInSmallestUnit > balanceInSmallestUnit;
    }, [tokenBalance, amount, selectedSendToken]);

    return {
        tokenBalance,
        formattedBalance,
        insufficientBalance,
        balanceLoading,
        senderBalance,
    };
}
