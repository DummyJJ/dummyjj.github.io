// Wrap-around track index.
export function createPlaylist(length, start = 0) {
  const wrap = i => ((i % length) + length) % length;
  const p = {
    index: wrap(start),
    go(i) { return (p.index = wrap(i)); },
    next() { return p.go(p.index + 1); },
    prev() { return p.go(p.index - 1); },
  };
  return p;
}
