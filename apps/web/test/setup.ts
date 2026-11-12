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
