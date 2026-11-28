// Volume at `elapsed` ms into a linear fade-out from v0 over fadeMs, clamped to [0, v0].
// (requestAnimationFrame timestamps can be slightly earlier than the fade's start time,
// and setting audio.volume above 1 throws.)
export function fadeVolume(v0, elapsed, fadeMs) {
  const k = Math.min(1, Math.max(0, elapsed / fadeMs));
  return v0 * (1 - k);
}
