import { describe, expect, it } from "vitest";
import {
  bothMaharajUpdated,
  getChowkaDateBounds,
  isValidChowkaDate,
  sortChowkaRows,
} from "../../js/chowka-logic.js";

describe("current Muni Shri ordering rules", () => {
  it("requires all three current names", () => {
    expect(bothMaharajUpdated([])).toBe(false);
    expect(
      bothMaharajUpdated([
        { maharaj: "AjitSagarJi" },
        { maharaj: "ViditSagarJi" },
      ]),
    ).toBe(false);
    expect(
      bothMaharajUpdated([
        { maharaj: "AjitSagarJi" },
        { maharaj: "ViditSagarJi" },
        { maharaj: "VijitSagarJi" },
      ]),
    ).toBe(true);
  });

  it("does not treat duplicate entries as a missing Muni Shri", () => {
    expect(
      bothMaharajUpdated([
        { maharaj: "AjitSagarJi" },
        { maharaj: "ViditSagarJi" },
        { maharaj: "ViditSagarJi" },
      ]),
    ).toBe(false);
  });

  it("sorts current names in Ajit, Vidit, Vijit order", () => {
    const rows = [
      { id: "vijit", maharaj: "VijitSagarJi" },
      { id: "other", maharaj: "Other Maharaj" },
      { id: "vidit", maharaj: "ViditSagarJi" },
      { id: "ajit", maharaj: "AjitSagarJi" },
    ];

    expect(sortChowkaRows(rows).map((row) => row.id)).toEqual([
      "ajit",
      "vidit",
      "vijit",
      "other",
    ]);
  });
});

describe("legacy date boundaries", () => {
  const today = new Date(2026, 7, 25);

  it("allows today and exactly 30 days ago", () => {
    expect(isValidChowkaDate("2026-08-25", today)).toBe(true);
    expect(isValidChowkaDate("2026-07-26", today)).toBe(true);
  });

  it("rejects future dates and dates older than 30 days", () => {
    expect(isValidChowkaDate("2026-08-26", today)).toBe(false);
    expect(isValidChowkaDate("2026-07-25", today)).toBe(false);
  });

  it("returns the expected picker boundaries", () => {
    expect(getChowkaDateBounds(today)).toEqual({
      min: "2026-07-26",
      max: "2026-08-25",
    });
  });
});
