import { expect, it } from "vitest";
import { money } from "@/lib/format";
it("preserves cents when displaying recorded payments", () => { expect(money(125.5, "EUR")).toBe("€125.50"); });
