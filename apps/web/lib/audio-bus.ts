/** Only one thing plays at a time: starting any audio pauses every other player (chat answers, Quran page, verse buttons). */
const EVENT = "deen:audio-play";
export const announcePlaying = (id: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: id }));
export function pauseWhenOthersPlay(id: string, pause: () => void) {
  const h = (e: Event) => { if ((e as CustomEvent).detail !== id) pause(); };
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
}
