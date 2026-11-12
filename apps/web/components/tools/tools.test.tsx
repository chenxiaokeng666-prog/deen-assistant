import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ api: vi.fn(), toast: { error: vi.fn(), success: vi.fn() }, locale: { v: "en" } }));
vi.mock("@/lib/api", () => ({ api: h.api, API: "" }));
vi.mock("sonner", () => ({ toast: h.toast }));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ locale: h.locale.v, setLocale: vi.fn(), t: (k: string) => k }) }));

import { ZakatWizard } from "./ZakatWizard";
import { HijriTab } from "./HijriTab";
import { PrayerTab } from "./PrayerTab";
import { RamadanTab } from "./RamadanTab";

const PRICES = { currency: "BDT", goldPerGram: 12500, silverPerGram: 125, fetchedAt: new Date().toISOString() };
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); h.locale.v = "en"; });
const field = (name: RegExp | string) => screen.getByLabelText(name);
const typeInto = async (name: RegExp | string, text: string) => { const el = field(name); await userEvent.clear(el); await userEvent.type(el, text); };
const next = () => userEvent.click(screen.getByRole("button", { name: /^(Next|Calculate)$/ }));

describe("ZakatWizard", () => {
  it("fetches live prices for the chosen currency and blocks the first step until prices exist", async () => {
    h.api.mockRejectedValue(new Error("down")); h.locale.v = "bn";
    render(<ZakatWizard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("দাম আনা যায়নি"); expect(h.api).toHaveBeenCalledWith("/v1/prices?currency=BDT"); // Bengali default currency
    expect(screen.getByRole("button", { name: "পরবর্তী" })).toBeDisabled();
    h.api.mockResolvedValue(PRICES); await userEvent.click(screen.getByRole("button", { name: "রিফ্রেশ" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "পরবর্তী" })).toBeEnabled()); expect(field("প্রতি গ্রাম সোনার দাম")).toHaveValue("12500");
  });

  it("walks the steps, accepts Bengali digits, posts the right payload, and explains the result", async () => {
    h.api.mockImplementation(async (path: string, init?: any) => {
      if (path.startsWith("/v1/prices")) return PRICES;
      if (path === "/v1/zakat") return { currency: "BDT", nisabBasis: "silver", items: [{ key: "cash", amount: 500000 }, { key: "gold", amount: 625000 }], totalAssets: 1125000, liabilities: 100000, netWealth: 1025000, nisab: 76545, nisabGoldValue: 1093350, nisabSilverValue: 76545, eligible: true, zakatOnPool: 25625, other: [{ key: "irrigatedCrops", amount: 100000, rate: 0.05, zakat: 5000 }], totalZakat: 30625, notes: ["crops-nisab-not-checked"], hawlCompleted: true, includeJewelry: false };
      return {};
    });
    render(<ZakatWizard />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
    await userEvent.selectOptions(field("Currency"), "BDT"); await userEvent.selectOptions(field("Madhhab"), "hanafi"); await next();
    await typeInto("Cash in hand", "৫,০০,০০০"); await next(); // Bengali digits with separators
    await typeInto(/Gold you own/, "50"); expect(screen.getByText("Counted for your madhhab (Hanafi).")).toBeInTheDocument(); await next();
    await next(); // business (skipped)
    await typeInto(/irrigated at a cost/, "100000"); await next();
    await typeInto("Loans you owe", "100000"); await next(); // -> Calculate
    const post = h.api.mock.calls.find((c) => c[0] === "/v1/zakat")!; expect(post[1].json).toMatchObject({ currency: "BDT", madhhab: "hanafi", hawlCompleted: true, goldPricePerGram: 12500, silverPricePerGram: 125, cash: 500000, goldGrams: 50, irrigatedCrops: 100000, debts: 100000 });
    expect(post[1].json.tradeGoods).toBeUndefined(); // empty fields are not sent
    const result = await screen.findByRole("region", { name: "Result" });
    expect(within(result).getByText(/BDT\s*30,625/)).toBeInTheDocument(); expect(within(result).getByText("Irrigated harvest (5%)")).toBeInTheDocument();
    expect(within(result).getByText(/minimum harvest/)).toBeInTheDocument(); expect(within(result).getByText(/Educational estimate/)).toBeInTheDocument();
    await userEvent.click(within(result).getByRole("button", { name: "Start over" })); expect(await screen.findByLabelText("Currency")).toBeInTheDocument();
  });

  it("shows the non-Hanafi jewelry rule and lets the user override it", async () => {
    h.api.mockResolvedValue(PRICES); render(<ZakatWizard />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()); await userEvent.selectOptions(field("Madhhab"), "shafii"); await next(); await next();
    expect(screen.getByText(/Usually exempt for your madhhab/)).toBeInTheDocument(); const box = screen.getByLabelText("Count jewelry anyway") as HTMLInputElement; expect(box.checked).toBe(false);
  });

  it("explains a below-nisab result", async () => {
    h.api.mockImplementation(async (p: string) => (p.startsWith("/v1/prices") ? PRICES : { currency: "BDT", nisabBasis: "silver", items: [{ key: "cash", amount: 1000 }], totalAssets: 1000, liabilities: 0, netWealth: 1000, nisab: 76545, eligible: false, zakatOnPool: 0, other: [], totalZakat: 0, notes: ["below-nisab"], hawlCompleted: true, includeJewelry: false }));
    render(<ZakatWizard />); await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeEnabled());
    for (let i = 0; i < 5; i++) await next(); await next();
    expect(await screen.findByText("No zakat is due on this wealth.")).toBeInTheDocument(); expect(screen.getByText(/below the nisab/)).toBeInTheDocument();
  });
});

describe("HijriTab", () => {
  const conv = (over: any) => ({ direction: "g2h", year: 1446, month: 9, day: 1, monthName: "Ramadan", weekday: "Saturday", ...over });
  it("shows today's Hijri date and converts Gregorian -> Hijri", async () => {
    h.api.mockImplementation(async (p: string) => (p.includes("dir=g2h&date=2025-03-01") ? conv({ day: 1 }) : conv({ year: 1448, month: 6, day: 2, monthName: "Jumada II" })));
    render(<HijriTab />); expect(await screen.findByText(/Today: 2 Jumada II 1448/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Gregorian Date"), "2025-03-01"); await userEvent.click(screen.getByRole("button", { name: "Convert" }));
    expect(await screen.findByText("1 Ramadan 1446 AH")).toBeInTheDocument(); expect(h.api).toHaveBeenCalledWith("/v1/hijri?dir=g2h&date=2025-03-01&lang=en");
  });
  it("converts Hijri -> Gregorian with zero-padded input, and reports impossible dates", async () => {
    h.api.mockImplementation(async (p: string) => { if (p.includes("dir=h2g")) { if (p.includes("1448-13")) throw new Error("bad"); return conv({ direction: "h2g", gregorian: "2027-02-08", weekday: "Monday" }); } return conv({}); });
    render(<HijriTab />); await userEvent.click(screen.getByRole("tab", { name: "Hijri → Gregorian" }));
    await userEvent.type(screen.getByLabelText("Year"), "1448"); await userEvent.clear(screen.getByLabelText("Day")); await userEvent.type(screen.getByLabelText("Day"), "1"); await userEvent.click(screen.getByRole("button", { name: "Convert" }));
    expect(await screen.findByText("2027-02-08")).toBeInTheDocument(); expect(h.api).toHaveBeenCalledWith("/v1/hijri?dir=h2g&date=1448-09-01&lang=en");
    expect(screen.getByRole("button", { name: "Convert" })).toBeEnabled();
  });
  it("shows Bengali digits for the converted date", async () => {
    h.locale.v = "bn"; h.api.mockResolvedValue(conv({ year: 1448, day: 2, monthName: "জমাদিউস সানি", weekday: "শুক্রবার" })); render(<HijriTab />);
    expect(await screen.findByText(/আজ: ২ জমাদিউস সানি ১৪৪৮/)).toBeInTheDocument();
  });
});

describe("PrayerTab and RamadanTab", () => {
  const prayer = { fajr: "04:40", sunrise: "06:00", dhuhr: "11:55", asr: "15:30", maghrib: "17:50", isha: "19:10", method: "Karachi", hanafiAsr: true, timeZone: "Asia/Dhaka", qiblaDegrees: 277.2, hijri: "2 Jumada II 1448 AH" };
  const geo = { name: "Dhaka, Dhaka Metropolitan, Dhaka District", lat: 23.76, lng: 90.39, timeZone: "Asia/Dhaka" };
  it("finds a place by name, then shows times with the regional method and Hijri date", async () => {
    h.api.mockImplementation(async (p: string) => (p.startsWith("/v1/geocode") ? geo : p.startsWith("/v1/prayer") ? prayer : {}));
    render(<PrayerTab />); await userEvent.type(screen.getByLabelText("Place"), "Dhaka"); await userEvent.click(screen.getByRole("button", { name: "Find" }));
    expect(await screen.findByText("04:40")).toBeInTheDocument(); expect(screen.getByText(/Karachi · Hanafi Asr · Asia\/Dhaka/)).toBeInTheDocument(); expect(screen.getByText(/2 Jumada II 1448 AH/)).toBeInTheDocument();
    expect(h.api).toHaveBeenCalledWith(expect.stringMatching(/^\/v1\/prayer\?lat=23\.76&lng=90\.39&tz=Asia%2FDhaka$/));
    await userEvent.selectOptions(screen.getByLabelText("Calculation method"), "Egyptian"); await waitFor(() => expect(h.api).toHaveBeenCalledWith(expect.stringContaining("method=Egyptian")));
    expect(JSON.parse(localStorage.getItem("deen:place")!)).toMatchObject({ lat: 23.76 }); // remembered for next time
  });
  it("tells the user when a place cannot be found", async () => {
    h.api.mockRejectedValue(Object.assign(new Error("place_not_found"), { status: 404 })); render(<PrayerTab />);
    await userEvent.type(screen.getByLabelText("Place"), "Nowhereville"); await userEvent.click(screen.getByRole("button", { name: "Find" })); expect(await screen.findByRole("alert")).toHaveTextContent("Could not find that place");
  });
  it("Ramadan: defaults to the upcoming year, lists every day, and highlights today", async () => {
    localStorage.setItem("deen:place", JSON.stringify({ lat: 23.76, lng: 90.39, timeZone: "Asia/Dhaka", name: "Dhaka" }));
    const today = new Date().toISOString().slice(0, 10);
    h.api.mockImplementation(async (p: string) => p.startsWith("/v1/hijri") ? { year: 1448, month: 6 } : { hijriYear: 1448, start: "2027-02-08", end: today, method: "Karachi", timeZone: "Asia/Dhaka", place: "Dhaka", note: "", days: [{ day: 1, date: "2027-02-08", weekday: "Mon", sehriEnds: "05:10", iftar: "17:58" }, { day: 30, date: today, weekday: "Today", sehriEnds: "04:41", iftar: "18:20" }] });
    render(<RamadanTab />); expect(await screen.findByText("05:10")).toBeInTheDocument(); expect(h.api).toHaveBeenCalledWith(expect.stringContaining("year=1448")); // month 6 -> this year's Ramadan
    expect(document.querySelector('[aria-current="date"]')).toHaveTextContent("04:41");
  });
  it("Ramadan: after Ramadan has passed, the default moves to next year", async () => {
    h.api.mockImplementation(async (p: string) => (p.startsWith("/v1/hijri") ? { year: 1447, month: 10 } : { hijriYear: 1448, days: [], start: "", end: "", method: "", timeZone: "", note: "" }));
    localStorage.setItem("deen:place", JSON.stringify({ lat: 1, lng: 1 })); render(<RamadanTab />); await waitFor(() => expect(h.api).toHaveBeenCalledWith(expect.stringContaining("year=1448")));
  });
});
