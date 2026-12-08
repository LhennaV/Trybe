import { describe, expect, it } from "vitest";
import { SEARCH_HOBBIES_MAX, SEARCH_TEXT_MAX, searchQuerySchema } from "@/shared/contracts/search";

describe("searchQuerySchema", () => {
  it("trims the text and keeps the defaults", () => {
    expect(searchQuerySchema.parse({ q: "  pottery wheel " })).toEqual({ q: "pottery wheel", limit: 20 });
  });

  it("treats a blank q as no q (browse by hobby)", () => {
    expect(searchQuerySchema.parse({ q: "   ", hobby: "pottery" })).toEqual({ hobby: ["pottery"], limit: 20 });
  });

  it("needs at least 2 characters and at most the max", () => {
    expect(searchQuerySchema.safeParse({ q: "a" }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ q: "ab" }).success).toBe(true);
    expect(searchQuerySchema.safeParse({ q: "x".repeat(SEARCH_TEXT_MAX + 1) }).success).toBe(false);
  });

  it("takes one hobby or many, up to the max", () => {
    expect(searchQuerySchema.parse({ hobby: ["pottery", "film-photography"] }).hobby).toEqual(["pottery", "film-photography"]);
    const tooMany = Array.from({ length: SEARCH_HOBBIES_MAX + 1 }, (_, i) => `h${i}`);
    expect(searchQuerySchema.safeParse({ hobby: tooMany }).success).toBe(false);
  });

  it("accepts only trade or inspo for show, and rejects unknown params", () => {
    expect(searchQuerySchema.safeParse({ show: "trade" }).success).toBe(true);
    expect(searchQuerySchema.safeParse({ show: "all" }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ sort: "newest" }).success).toBe(false);
  });
});
