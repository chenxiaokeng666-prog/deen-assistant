/** Mirrors @deen/shared REF_SOURCE (kept local so the web bundle does not depend on the server package). */
export const REF_TOKEN = /\[((?:quran:\d{1,3}:\d{1,3})|(?:hadith:[a-z]+:\d+(?:\.\d+)?))\]/g;
export const HADITH_COLLECTIONS: Record<string, string> = {
  bukhari: "Sahih al-Bukhari", muslim: "Sahih Muslim", abudawud: "Sunan Abi Dawud",
  tirmidhi: "Jami' at-Tirmidhi", nasai: "Sunan an-Nasa'i", ibnmajah: "Sunan Ibn Majah",
};
export function refLabel(ref: string) {
  const [kind, a, b] = ref.split(":");
  return kind === "quran" ? `Quran ${a}:${b}` : `${HADITH_COLLECTIONS[a!] ?? a} #${b}`;
}
