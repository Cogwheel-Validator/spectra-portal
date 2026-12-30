import { expect, test } from "vitest";
import type { ClientChain } from "@/components/modules/tomlTypes";
import { getImpact, getResponseImpact, scalePosition } from "@/components/ui/send/priceImpact";
import { feeReserve, spendableBalance } from "@/lib/fees";
import type { FindPathResponse } from "@/lib/generated/pathfinder/v2beta/pathfinder_v2beta_find_path_pb";
import { baseUnitsToDecimalString, humanToBaseUnits } from "@/lib/utils";

const chain = (denom: string, average: number, isDex = false) =>
    ({
        is_dex: isDex,
        keplr_chain_config: {
            fee_currencies: [
                { coin_minimal_denom: denom, gas_price_step: { average } },
                { coin_minimal_denom: "usecond", gas_price_step: { average } },
            ],
        },
    }) as unknown as ClientChain;

test("base units convert to an exact decimal string and back", () => {
    // Half of 0.000000001 INJ used to be rounded to 0
    const half = baseUnitsToDecimalString(1_000_000_000n / 2n, 18);
    expect(half).toBe("0.0000000005");
    expect(humanToBaseUnits(half, 18)).toBe("500000000");

    expect(baseUnitsToDecimalString(123456789012345678901n, 18)).toBe("123.456789012345678901");
    expect(baseUnitsToDecimalString(1_500_000n, 6)).toBe("1.5");
    expect(baseUnitsToDecimalString(2_000_000n, 6)).toBe("2");
    expect(baseUnitsToDecimalString(0n, 6)).toBe("0");
    expect(baseUnitsToDecimalString(42n, 0)).toBe("42");
});

test("a fee reserve is set aside for the token that pays the fees only", () => {
    const injective = chain("inj", 1_000_000_000);
    expect(feeReserve(injective, "inj")).toBe(500_000_000_000_000n); // 0.0005 INJ
    expect(feeReserve(injective, "peggy0x")).toBe(0n);
    expect(feeReserve(injective, "usecond")).toBe(0n);
    expect(feeReserve(undefined, "inj")).toBe(0n);
    expect(feeReserve(chain("uosmo", 0.1, true), "uosmo")).toBe(300_000n);
});

test("the spendable balance never goes below zero", () => {
    const hub = chain("uatom", 0.025);
    expect(spendableBalance(1_000_000n, hub, "uatom")).toBe(987_500n);
    expect(spendableBalance(100n, hub, "uatom")).toBe(0n);
    expect(spendableBalance(100n, hub, "ibc/other")).toBe(100n);
});

test("the impact scale is linear and ends at 6%", () => {
    expect(scalePosition(0)).toBe("0%");
    expect(Number.parseFloat(scalePosition(1))).toBeCloseTo(100 / 6);
    expect(scalePosition(3)).toBe("50%");
    expect(scalePosition(20)).toBe("100%");
});

test("price impact is read from swap quotes only", () => {
    const swap = {
        success: true,
        route: { case: "brokerSwap", value: { swap: { priceImpact: "-0.05" } } },
    } as unknown as FindPathResponse;
    expect(getResponseImpact(swap)).toEqual(getImpact(-0.05));
    expect(getResponseImpact(swap)?.level).toBe("high");

    const direct = { success: true, route: { case: "direct", value: {} } };
    expect(getResponseImpact(direct as unknown as FindPathResponse)).toBeNull();
    expect(getResponseImpact(null)).toBeNull();
});
