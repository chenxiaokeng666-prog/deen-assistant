// @vitest-environment node
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { H, W, renderCard } from "./card";

describe("share card", () => {
  it("renders a 1200x630 PNG for a Quran verse with Bengali text", async () => {
    const png = await renderCard({ label: "Quran 2:153", arabic: "يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوا۟ ٱسْتَعِينُوا۟ بِٱلصَّبْرِ", text: "হে মুমিন গণ! তোমরা ধৈর্য্য ও নামাযের মাধ্যমে সাহায্য প্রার্থনা কর।", lang: "bn" });
    const m = await sharp(png).metadata();
    expect([m.format, m.width, m.height]).toEqual(["png", W, H]);
  });
  it("copes with very long text and with a passage that has no Arabic", async () => {
    const long = "word ".repeat(400);
    for (const c of [{ label: "Bukhari · 1", arabic: "ا".repeat(900), text: long, lang: "en" as const }, { label: "Muslim · 2", text: long, lang: "en" as const }]) {
      const m = await sharp(await renderCard(c)).metadata(); expect([m.width, m.height]).toEqual([W, H]);
    }
  });
});
