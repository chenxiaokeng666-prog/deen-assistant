import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// jsdom lacks these browser APIs used by the UI
if (!window.matchMedia) window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false, onchange: null })) as any;
Element.prototype.scrollIntoView = vi.fn();
(window as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

// Radix UI (dropdowns, dialogs) expects pointer-capture APIs that jsdom lacks
(Element.prototype as any).hasPointerCapture ??= () => false;
(Element.prototype as any).setPointerCapture ??= () => {};
(Element.prototype as any).releasePointerCapture ??= () => {};
if (!(window as any).CSS) (window as any).CSS = {};
(window as any).CSS.escape ??= (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
(Element.prototype as any).scrollTo ??= vi.fn();

// jsdom does not implement media playback: a minimal fake that lets tests drive play/pause/ended and records src
export const media = { played: [] as string[] };
Object.defineProperty(HTMLMediaElement.prototype, "paused", { configurable: true, get() { return (this as any).__paused ?? true; } });
(HTMLMediaElement.prototype as any).play = vi.fn(function (this: HTMLMediaElement) { (this as any).__paused = false; media.played.push(this.src); queueMicrotask(() => this.dispatchEvent(new Event("play"))); return Promise.resolve(); });
(HTMLMediaElement.prototype as any).pause = vi.fn(function (this: HTMLMediaElement) { (this as any).__paused = true; this.dispatchEvent(new Event("pause")); });
(HTMLMediaElement.prototype as any).load = vi.fn();

// Node 25 ships an experimental global localStorage that shadows jsdom's and lacks clear(): use a real in-memory Storage
class MemStorage implements Storage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); } getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; } key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { this.m.set(k, String(v)); }
  [name: string]: any;
}
for (const name of ["localStorage", "sessionStorage"] as const) Object.defineProperty(window, name, { value: new MemStorage(), configurable: true });
