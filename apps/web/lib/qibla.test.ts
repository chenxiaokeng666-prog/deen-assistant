import { describe, expect, it } from "vitest";
import { arrowRotation, headingFrom } from "./qibla";

describe("qibla compass", () => {
  it("points the arrow relative to where the phone faces", () => {
    expect(arrowRotation(278, 0)).toBe(278); expect(arrowRotation(278, 278)).toBe(0); expect(arrowRotation(10, 350)).toBe(20); expect(arrowRotation(0, 90)).toBe(270);
  });
  it("reads the heading on iOS and Android, ignoring relative-only readings", () => {
    expect(headingFrom({ webkitCompassHeading: 123 })).toBe(123);
    expect(headingFrom({ alpha: 90, absolute: true })).toBe(270);
    expect(headingFrom({ alpha: 0, absolute: true })).toBe(0);
    expect(headingFrom({ alpha: 90, absolute: false })).toBeNull();
    expect(headingFrom({ alpha: null, absolute: true })).toBeNull();
  });
});
