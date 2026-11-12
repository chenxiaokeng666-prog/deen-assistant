import { describe, expect, it } from "vitest";
import { detectLocale, isValidRef } from "./index.js";

describe("detectLocale", () => {
  it.each([
    ["What does the Quran say about patience?", "en"],
    ["Is it permissible to pray with shoes on?", "en"],
    ["কুরআনে ধৈর্য সম্পর্কে কী বলা হয়েছে?", "bn"],
    ["ما حكم الصلاة في الطائرة؟", "ar"],
    ["Hajj kora foroj er dolil daw?", "bn"],
    ["Oju korar sothik niyom bolo?", "bn"],
    ["Namaz na porle ki hoy?", "bn"],
    ["Sud khaoa ki jayez?", "bn"],
    ["Zakat koto taka dite hoy?", "bn"],
    ["Maa baba er sathe kemon bebohar korbo?", "bn"],
  ])("%s -> %s", (q, want) => expect(detectLocale(q)).toBe(want));
  it("uses the fallback for very short text", () => { expect(detectLocale("why?", "bn")).toBe("bn"); expect(detectLocale("ok")).toBe("en"); });
  it("does not misread common English as Banglish", () => {
    for (const q of ["How do I make wudu for prayer at home?", "Can I read the Quran during my period?", "What is the ruling on interest in banking?", "Tell me about fasting in Ramadan and Eid"]) expect(detectLocale(q)).toBe("en");
  });
});

describe("isValidRef", () => {
  it("accepts quran, integer and decimal hadith refs", () => { for (const r of ["quran:2:255", "hadith:bukhari:1", "hadith:tirmidhi:391.2", "hadith:abudawud:35"]) expect(isValidRef(r)).toBe(true); });
  it("rejects malformed refs", () => { for (const r of ["quran:2", "quran:../x", "hadith:Bukhari:1", "hadith:bukhari:", "quran:2:255]", "x"]) expect(isValidRef(r)).toBe(false); });
});
