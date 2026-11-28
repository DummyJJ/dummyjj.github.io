// Classify a pointer drag (dx, dy in px) as a horizontal swipe.
// Vertical-dominant drags return null so page scrolling never changes the song.
export function detectSwipe(dx, dy, { min = 40, ratio = 1.5 } = {}) {
  if (Math.abs(dx) < min || Math.abs(dx) < ratio * Math.abs(dy)) return null;
  return dx < 0 ? "left" : "right";
}
