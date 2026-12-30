import { describe, expect, it } from "vitest";
import { aprToApy, bps, duration, parseUnitsSafe, usd } from "../src/lib/format";

describe("format", () => {
  it("parses user amounts", () => {
    expect(parseUnitsSafe("1,000.5", 6)).toBe(1_000_500_000n);
    expect(parseUnitsSafe("0", 6)).toBeNull();
    expect(parseUnitsSafe("1.1234567", 6)).toBeNull();
    expect(parseUnitsSafe("abc", 6)).toBeNull();
  });
  it("turns an Aave APR into APY", () => {
    expect(aprToApy(0.0343)).toBeCloseTo(0.0349, 4);
    expect(aprToApy(0)).toBe(0);
  });
  it("formats", () => {
    expect(usd(550_000_000, 0)).toBe("$550.00M");
    expect(bps(9000)).toBe("90%");
    expect(duration(172800)).toBe("2 days");
    expect(duration(3600)).toBe("1 hour");
  });
});
