import { describe, expect, it } from "vitest";
import { formatDinarsInput, formatMillimes, parseDinarsToMillimes } from "@/lib/money";

describe("formatMillimes", () => {
  it("formate les montants entiers en dinars tunisiens", () => {
    expect(formatMillimes(0)).toBe("0,000 DT");
    expect(formatMillimes(29900)).toBe("29,900 DT");
    expect(formatMillimes(7000)).toBe("7,000 DT");
    expect(formatMillimes(1234567890)).toBe("1 234 567,890 DT");
  });

  it("gère les montants négatifs et refuse les non-entiers", () => {
    expect(formatMillimes(-500)).toBe("-0,500 DT");
    expect(() => formatMillimes(12.5)).toThrow(RangeError);
    expect(() => formatMillimes(Number.NaN)).toThrow(RangeError);
  });
});

describe("formatDinarsInput", () => {
  it("retire les zéros inutiles sans flottants", () => {
    expect(formatDinarsInput(29900)).toBe("29.9");
    expect(formatDinarsInput(29000)).toBe("29");
    expect(formatDinarsInput(29500)).toBe("29.5");
    expect(formatDinarsInput(0)).toBe("0");
    expect(formatDinarsInput(-1)).toBe("");
  });
});

describe("parseDinarsToMillimes", () => {
  it("convertit une saisie en dinars vers des millimes entiers", () => {
    expect(parseDinarsToMillimes("29,9")).toEqual({ ok: true, value: 29900 });
    expect(parseDinarsToMillimes("29.900")).toEqual({ ok: true, value: 29900 });
    expect(parseDinarsToMillimes("0")).toEqual({ ok: true, value: 0 });
    expect(parseDinarsToMillimes(" 12 ")).toEqual({ ok: true, value: 12000 });
    expect(parseDinarsToMillimes("")).toEqual({ ok: true, value: undefined });
  });

  it("refuse les saisies invalides", () => {
    for (const input of ["abc", "-5", "1.2345", "1 000", "1,2,3", "12.", ".5"]) {
      expect(parseDinarsToMillimes(input), input).toEqual({ ok: false });
    }
  });
});
