// p02 phone music player: live comic-style UI laid over the drawn phone screen.
// Swipe (or prev/next, or ←/→) changes song; the drawn thumb flicks with each swipe.
// One <audio>, preload="none": a song downloads only when it's played, and nothing
// plays before the visitor touches the phone.
import { detectSwipe } from "./swipe.js";
import { createPlaylist } from "./playlist.js";
import { quadToMatrix3d } from "./quad.js";
import { fadeVolume } from "./fade.js";
import { SONGS } from "./content.js";

const SCREEN_BOX = [300, 680]; // logical size of the screen UI (matches the screen's proportions)

export function initPlayer(root, songs = SONGS) {
  const $ = sel => root.querySelector(sel);
  const art = $(".phone-art"), screen = $(".screen"), thumb = $(".thumb");
  const audio = $("audio"), cover = $(".cover"), title = $(".song-title");
  const playBtn = $(".play"), fill = $(".bar-fill"), bar = $(".bar");
  const list = createPlaylist(songs.length);
  const failed = new Set();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let unlocked = false, loadedIndex = -1, suppressClick = false, fadeRaf = 0;

  // --- fit the UI onto the tilted screen
  const corners = art.dataset.corners.trim().split(/\s+/).map(p => p.split(",").map(Number));
  const fit = () => {
    const { width: w, height: h } = art.getBoundingClientRect();
    const pts = corners.map(([x, y]) => [x / 100 * w, y / 100 * h]);
    screen.style.transform = quadToMatrix3d(...SCREEN_BOX, pts);
  };
  const ro = new ResizeObserver(fit); ro.observe(art); fit();

  // --- UI state
  const render = () => {
    const s = songs[list.index];
    cover.src = s.cover;
    title.textContent = failed.has(list.index) ? `${s.title} — unavailable` : s.title;
    playBtn.disabled = failed.has(list.index);
    const playing = !audio.paused && loadedIndex === list.index;
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    playBtn.textContent = playing ? "❚❚" : "▶";
    if (loadedIndex !== list.index) fill.style.width = "0%";
  };

  const play = () => {
    if (failed.has(list.index)) return;
    unlocked = true;
    cancelAnimationFrame(fadeRaf); audio.volume = 1;
    if (loadedIndex !== list.index) { audio.src = songs[list.index].src; loadedIndex = list.index; }
    audio.play().catch(() => {}); // a rejected play (e.g. no gesture yet) just leaves it paused
  };

  // swiping is itself a gesture, so once unlocked every track change starts playing
  const change = dir => {
    dir === "left" ? list.prev() : list.next();
    if (!audio.paused) audio.pause();
    flick(dir);
    render();
    if (unlocked) play();
  };

  // thumb swipes across the screen edge: rotating about its joint, the tip reaches onto the
  // screen (ON) and back; "left" starts on the screen and sweeps away to the left.
  const ON = { rotate: 16, xPercent: 1 }, REST = { rotate: 0, xPercent: 0 }; // pivot at the hand's base
  const flick = dir => {
    if (reduce || !window.gsap) return;
    gsap.killTweensOf(thumb);
    const tl = gsap.timeline();
    if (dir === "right") {
      tl.fromTo(thumb, REST, { ...ON, duration: .16, ease: "power2.out" })
        .to(thumb, { ...REST, duration: .24, ease: "power2.inOut" });
    } else {
      tl.fromTo(thumb, REST, { ...ON, duration: .08, ease: "power1.out" })
        .to(thumb, { rotate: -5, xPercent: -1, duration: .18, ease: "power2.out" })
        .to(thumb, { ...REST, duration: .18, ease: "power2.inOut" });
    }
  };

  // --- events
  audio.addEventListener("play", render);
  audio.addEventListener("pause", render);
  audio.addEventListener("ended", () => change("right"));
  audio.addEventListener("timeupdate", () => {
    if (audio.duration) fill.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
  });
  audio.addEventListener("error", () => {
    if (!audio.getAttribute("src")) return;
    failed.add(loadedIndex); loadedIndex = -1; audio.removeAttribute("src"); render();
  });

  playBtn.addEventListener("click", () => { if (suppressClick) return; audio.paused || loadedIndex !== list.index ? play() : audio.pause(); });
  $(".prev").addEventListener("click", () => { if (!suppressClick) { unlocked = true; change("left"); } });
  $(".next").addEventListener("click", () => { if (!suppressClick) { unlocked = true; change("right"); } });
  bar.addEventListener("click", e => {
    if (!audio.duration) return;
    const r = bar.getBoundingClientRect();
    audio.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * audio.duration;
  });

  // swipe on the whole phone (vertical drags fall through to page scroll: touch-action: pan-y)
  let start = null;
  art.addEventListener("pointerdown", e => { start = [e.clientX, e.clientY]; suppressClick = false; });
  art.addEventListener("pointerup", e => {
    if (!start) return;
    const dir = detectSwipe(e.clientX - start[0], e.clientY - start[1]);
    start = null;
    if (dir) { suppressClick = true; setTimeout(() => (suppressClick = false), 0); unlocked = true; change(dir); }
  });
  art.addEventListener("pointercancel", () => (start = null));
  art.addEventListener("dragstart", e => e.preventDefault()); // dragging the cover image would cancel the swipe

  root.addEventListener("keydown", e => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); unlocked = true; change(e.key === "ArrowLeft" ? "left" : "right"); }
    else if (e.key === " " && e.target === root) { e.preventDefault(); playBtn.click(); }
  });

  render();

  return {
    pause(fadeMs = 400) {
      if (audio.paused) return;
      const v0 = audio.volume, t0 = performance.now();
      cancelAnimationFrame(fadeRaf);
      const step = t => {
        const elapsed = t - t0;
        audio.volume = fadeVolume(v0, elapsed, fadeMs);
        if (elapsed < fadeMs) fadeRaf = requestAnimationFrame(step);
        else { audio.pause(); audio.volume = v0; }
      };
      fadeRaf = requestAnimationFrame(step);
    },
    destroy() { ro.disconnect(); audio.pause(); },
  };
}
