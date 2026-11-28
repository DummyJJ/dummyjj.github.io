// Phone scroll snap, kept gentle: it never pulls while a scene is animating. Only when the
// visitor stops in a hand-over gap (one scene's stage has let go, the next isn't fully on
// screen yet) does the page ease to the nearer edge of that gap.

// scenes: [top, height] in px; stage: sticky stage height in px -> [[gapStart, gapEnd], ...]
export const gaps = (scenes, stage) =>
  scenes.slice(0, -1).map(([top, h], i) => [top + h - stage, scenes[i + 1][0]]);

export function snapTarget(y, gapList) {
  for (const [a, b] of gapList) if (y > a && y < b) return y - a < b - y ? a : b;
  return y;
}
