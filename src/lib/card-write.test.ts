import { describe, expect, it } from "vitest";
import { prepareCardWriteInput, validateCardSerialInput } from "./card-write";

describe("prepareCardWriteInput", () => {
  it("normalizes variation labels on write", () => {
    const payload = prepareCardWriteInput({
      player: "Test Player",
      variation: "Base SIlver Prizm",
    });
    expect(payload.variation).toBe("Base Silver Prizm");
  });
});

describe("validateCardSerialInput", () => {
  it("accepts empty and well-formed serials", () => {
    for (const value of [null, undefined, "", "  ", "12/99", "/25", "1 / 1", "SP"]) {
      expect(validateCardSerialInput(value)).toBeNull();
    }
  });

  it("rejects a serial turned into a spreadsheet date number", () => {
    expect(validateCardSerialInput("45658")).toBe("errors.invalidSerialFormat");
    expect(validateCardSerialInput(" 45658.5 ")).toBe("errors.invalidSerialFormat");
  });
});

describe("asking price", () => {
  it("keeps its own currency, independent of the purchase currency", () => {
    const prepared = prepareCardWriteInput({
      player: "A",
      purchasePriceCents: 1000,
      purchaseCurrency: "USD",
      askingPriceCents: "25,50",
      askingCurrency: "eur",
    });
    expect(prepared.purchaseCurrency).toBe("USD");
    expect(prepared.askingPriceCents).toBe(2550);
    expect(prepared.askingCurrency).toBe("EUR");
  });

  it("defaults to EUR with a price and drops the currency without one", () => {
    expect(
      prepareCardWriteInput({ player: "A", askingPriceCents: 900 }).askingCurrency
    ).toBe("EUR");
    const unpriced = prepareCardWriteInput({ player: "A", askingCurrency: "USD" });
    expect(unpriced.askingPriceCents).toBeNull();
    expect(unpriced.askingCurrency).toBeNull();
  });
});
