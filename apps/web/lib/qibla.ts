/** Rotation (degrees clockwise) for an arrow that should point to the Qibla, given the Qibla bearing and the phone's compass heading. */
export const arrowRotation = (qibla: number, heading: number) => (((qibla - heading) % 360) + 360) % 360;
/** Heading from a device orientation event: iOS gives webkitCompassHeading; others give alpha (counter-clockwise from north) on the absolute event. */
export function headingFrom(e: { webkitCompassHeading?: number; alpha?: number | null; absolute?: boolean }): number | null {
  if (typeof e.webkitCompassHeading === "number" && Number.isFinite(e.webkitCompassHeading)) return e.webkitCompassHeading;
  if (typeof e.alpha === "number" && e.absolute) return (360 - e.alpha) % 360;
  return null;
}
