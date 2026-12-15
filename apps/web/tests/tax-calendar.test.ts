import { describe, expect, it } from "vitest";
import { obligations, otherRemittances } from "@/lib/tax-calendar";

const get = (id: string) => obligations.find((item) => item.id === id);

describe("GRA tax calendar", () => {
  it("lists all 18 return types from the leaflet in order", () => {
    expect(obligations).toHaveLength(18);
    expect(obligations.map((item) => item.number)).toEqual(
      Array.from({ length: 18 }, (_, index) => index + 1),
    );
    expect(new Set(obligations.map((item) => item.id)).size).toBe(18);
  });

  it("uses Monthly, Quarterly and Annually, never Annual", () => {
    const cadences: string[] = obligations.map((item) => item.cadence);
    expect(new Set(cadences)).toEqual(new Set(["Monthly", "Quarterly", "Annually"]));
    expect(cadences).not.toContain("Annual");
  });

  it("keeps the leaflet filing dates for the key returns", () => {
    expect(get("paye-monthly")?.due).toBe("Within 15 days after the end of each calendar month");
    expect(get("paye-annual")?.due).toBe("On or before 30 April of the following year");
    expect(get("vat")?.due).toContain("last working day");
    expect(get("excise")?.due).toContain("21st");
    expect(get("cst")?.due).toContain("21st");
  });

  it("keeps SSNIT outside the GRA table", () => {
    expect(otherRemittances.map((item) => item.id)).toEqual(["ssnit"]);
  });
});
