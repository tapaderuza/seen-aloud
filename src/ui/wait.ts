/** Long enough to go and do something else. */
const LONG = 180;

/**
 * Minutes left of a long wait, once there is enough behind it to say so, or null. Said again only when half of
 * what was announced is gone, so that a screen reader is not flooded.
 */
export function longWait(): (seconds: number, share: number) => number | null {
  let told = Infinity;
  return (seconds, share) => {
    if (seconds < 20 || share < 0.02 || share >= 1) return null;
    const left = (seconds / share) * (1 - share);
    if (left < LONG || left > told / 2) return null;
    told = left;
    return Math.max(1, Math.round(left / 60));
  };
}
