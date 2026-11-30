// Scroll-driven comic. Each <section class="scene"> gets one GSAP timeline scrubbed by
// its scroll range (positions 0..1). Its .stage is position: sticky, so it stays on
// screen while the scene scrolls past.
//
// Rule of thumb for layered panels: keep subject vs background motion around 1% of
// the frame width; past ~20px the inpainted fill behind subjects starts to show.

import { initPlayer } from "./player.js";
import { initOverlays } from "./overlay.js";
import { gaps, snapTarget } from "./snap.js";

gsap.registerPlugin(ScrollTrigger);

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(pointer: coarse)").matches || location.search.includes("touch"); // ?touch: test on desktop
ScrollTrigger.config({ ignoreMobileResize: true }); // Safari's toolbar showing/hiding isn't a resize

// Smooth scrolling (desktop: touch scrolling is native, and Lenis would fight the phone snap).
// Add ?nosmooth to the URL to turn it off (handy for debugging).
let lenis = null;
if (!touch && !reduceMotion && !location.search.includes("nosmooth") && window.Lenis) {
  lenis = new Lenis({ lerp: 0.09 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

gsap.to(".progress", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });

export const player = initPlayer(document.getElementById("phone-pane"));

// ---------- helpers ----------
function scene(id, build) {
  const el = document.getElementById(id);
  const q = sel => el.querySelector(sel);
  const tl = gsap.timeline({
    defaults: { ease: "none", duration: 1 },
    scrollTrigger: { trigger: el, start: "top top", end: "bottom bottom", scrub: 0.6 },
  });
  build(tl, q);
  tl.to({}, { duration: 0 }, 1); // pad so timeline positions map to 0..1 of the scroll
}

// comic-panel wipe; `from` is the starting clip-path inset
const wipe = (tl, frame, from = "inset(0 100% 0 0)") =>
  tl.fromTo(frame, { clipPath: from }, { clipPath: "inset(0% 0% 0% 0%)", duration: .18, ease: "power2.out" }, 0);

// inset close-up slides in from an offset and settles at a slight tilt
const slideIn = (tl, el, at, { endRotate = 0, ...from }) =>
  tl.fromTo(el, { autoAlpha: 0, ...from },
    { autoAlpha: 1, xPercent: 0, yPercent: 0, rotate: endRotate, duration: .2, ease: "back.out(1.4)" }, at);

// portrait camera: slide the 16:9 picture so panel x `fx` (0..100) is centred on screen.
// track = [[at, fx, duration], ...]; the first entry is where the camera starts.
const portrait = matchMedia("(max-aspect-ratio: 1/1)").matches;
function pan(tl, frame, track) {
  if (!portrait) return;
  const [[at0, fx0], ...rest] = track;
  gsap.set(frame, { "--fx": fx0 });   // a set at time 0 of a scrubbed timeline wouldn't render at the very top
  if (!rest.length) return;
  let prev = fx0;
  for (const [at, fx, duration] of rest) {
    tl.fromTo(frame, { "--fx": prev }, { "--fx": fx, duration, ease: "power1.inOut", immediateRender: false }, at);
    prev = fx;
  }
}
// reflow to the other layout when the phone turns
matchMedia("(max-aspect-ratio: 1/1)").addEventListener("change", () => location.reload());

const popBubble = (tl, el, at, duration = .08) =>
  tl.fromTo(el, { scale: 0, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration, ease: "back.out(2)" }, at);

// ---------- scenes ----------

// 01 — title fades; camera zooms from the vista to the tiny figure.
// The field (fg) zooms faster than sky/mountain (bg), which reads as depth.
scene("s1", (tl, q) => {
  const origin = "22% 82%"; // the figure
  tl.to(q(".title"), { y: -60, autoAlpha: 0, duration: .25 }, 0)
    .to("#s1 .menacing", { y: -40, autoAlpha: 0, duration: .22, stagger: .01 }, 0)
    .to(q(".hint"), { autoAlpha: 0, duration: .08 }, 0)
    .fromTo(q(".bg"), { scale: 1.02, transformOrigin: origin }, { scale: 1.7, duration: .9 }, .08)
    .fromTo(q(".fg"), { scale: 1.02, transformOrigin: origin }, { scale: 2.4, duration: .9 }, .08);
  pan(tl, q(".frame"), [[0, 75], [.08, 22, .8]]);          // Fuji -> the tiny figure
});

// 02 — slow push-in, small phone close-up, then the frame splits: the boy slides left and
// a big interactive phone player takes the right side. The scene holds while visitors swipe
// songs, then the phone leaves and the story continues. Portrait screens: the phone takes
// the centre and the panel dims behind it instead of a strict half split.
scene("s2", (tl, q) => {
  wipe(tl, q(".frame"));
  pan(tl, q(".frame"), [[0, 70], [.02, 55, .28]]);         // the boy -> his phone
  tl.fromTo(q(".bg"), { scale: 1.08 }, { scale: 1.02, duration: .3 }, 0)
    .fromTo(q(".fg"), { scale: 1.08, xPercent: 1 }, { scale: 1.02, xPercent: -.4, duration: .3 }, 0);
  slideIn(tl, q(".phone"), .1, { xPercent: 60, rotate: 12, endRotate: 4 }); // in by .30
  tl.to(q(".phone"), { autoAlpha: 0, xPercent: 40, duration: .04 }, .3);
  // split .30–.42, hold .42–.80, unsplit .80–.95
  const wrapSplit = portrait ? { autoAlpha: .35, scale: .96 } : { xPercent: -24, scale: .86 };
  tl.to(q(".wrap"), { ...wrapSplit, duration: .12, ease: "power2.inOut" }, .3)
    .fromTo(q("#phone-pane"), { autoAlpha: 0, xPercent: portrait ? 0 : 60, yPercent: portrait ? 30 : 0 },
      { autoAlpha: 1, xPercent: 0, yPercent: 0, duration: .12, ease: "power2.out" }, .3)
    .to(q("#phone-pane"), { autoAlpha: 0, xPercent: portrait ? 0 : 60, yPercent: portrait ? 30 : 0, duration: .15, ease: "power2.in" }, .8)
    .to(q(".wrap"), { autoAlpha: 1, xPercent: 0, scale: 1, duration: .15, ease: "power2.inOut" }, .8);
});

// 03 — profile drifts in; face close-up (Fuji in his glasses) from the left
scene("s3", (tl, q) => {
  wipe(tl, q(".frame"), "inset(0 0 100% 0)");
  tl.fromTo(q(".bg"), { scale: 1.12, xPercent: 1.5 }, { scale: 1.02, xPercent: 0 }, 0)
    .fromTo(q(".fg"), { scale: 1.04, xPercent: 1.2 }, { scale: 1.02, xPercent: 0 }, 0);
  pan(tl, q(".frame"), [[0, 50], [.05, 82, .4]]);          // trees -> his face
  slideIn(tl, q(".face"), .45, { xPercent: -60, rotate: -10, endRotate: -3 });
});

// 04 — park: camera glides from the runner (top-right) to the couple, then follows the
// dog dashing in (bottom-right). Camera = translate of the 1.5x .pano, in % of its size;
// limits are x ∈ [-33.3, 0], y ∈ [-32.8, 0].
scene("s4", (tl, q) => {
  wipe(tl, q(".frame"), "inset(0 0 0 100%)");
  const pano = q(".pano");
  tl.fromTo(pano, { xPercent: -33.3, yPercent: 0 },
      { xPercent: -9.7, yPercent: -17.4, duration: .32, ease: "power2.inOut" }, .08)
    .to(pano, { xPercent: -33.3, yPercent: -32.8, duration: .35, ease: "power2.inOut" }, .56)
    .fromTo(q(".dog"), { xPercent: 18, autoAlpha: 0 }, { xPercent: 0, autoAlpha: 1, duration: .32, ease: "power2.out" }, .58)
    .fromTo(q(".couple"), { xPercent: .3 }, { xPercent: -.3, duration: .9 }, .05); // ~17px drift
  popBubble(tl, q(".bubble"), .4, .06);
  pan(tl, q(".frame"), [[0, 55], [.08, 30, .32], [.56, 48, .35]]); // runner -> couple -> dog
});

// 05 — backpack close-up, then he gets sleepy
scene("s5", (tl, q) => {
  wipe(tl, q(".frame"));
  tl.fromTo(q(".bg"), { scale: 1.06 }, { scale: 1.02 }, 0)
    .fromTo(q(".fg"), { scale: 1.0 }, { scale: 1.05 }, 0);
  pan(tl, q(".frame"), [[0, 54], [0, 44, .9]]);            // along the backpack
  slideIn(tl, q(".sleepy"), .4, { xPercent: 50, rotate: 8, endRotate: 2 });
  popBubble(tl, q(".bubble"), .6, .1);
});

// 06 — sitting: Fuji/field, bag and boy drift at three depths
scene("s6", (tl, q) => {
  wipe(tl, q(".frame"), "inset(0 0 100% 0)");
  tl.fromTo(q(".bg"), { scale: 1.1, xPercent: 1 }, { scale: 1.03, xPercent: -.5 }, 0)
    .fromTo(q(".bag"), { scale: 1.09, xPercent: 1.4 }, { scale: 1.03, xPercent: -.15 }, 0)
    .fromTo(q(".fg"), { scale: 1.08, xPercent: 1.8 }, { scale: 1.03, xPercent: .2 }, 0);
  pan(tl, q(".frame"), [[0, 30], [.1, 72, .6]]);           // Fuji -> the boy
});

// 07 — hand sets the phone down
scene("s7", (tl, q) => {
  wipe(tl, q(".frame"), "inset(0 0 0 100%)");
  tl.fromTo(q(".bg"), { scale: 1.05 }, { scale: 1.02 }, 0)
    .fromTo(q(".fg"), { yPercent: -1.2, scale: 1.04 }, { yPercent: 0, scale: 1.02, duration: .6, ease: "power2.out" }, .1);
  pan(tl, q(".frame"), [[0, 44], [0, 56, .8]]);            // the hand and phone
});

// 08 — lying down: zoom anchored on his face and eyes-closed close-up, then the panel
// freezes in sepia and a "To Be Continued ⟶" banner slides in before night falls.
scene("s8", (tl, q) => {
  wipe(tl, q(".frame"), "inset(50% 0 50% 0)");
  const origin = "65% 8%"; // his face; bg uses the same origin so the layers stay aligned
  tl.fromTo(q(".bg"), { scale: 1.09, transformOrigin: origin }, { scale: 1.02, duration: .7 }, 0)
    .fromTo(q(".fg"), { scale: 1.1, transformOrigin: origin }, { scale: 1.02, duration: .7 }, 0);
  pan(tl, q(".frame"), [[0, 34], [.02, 70, .5]]);          // his legs -> his face
  tl
    .fromTo(q(".eyes"), { autoAlpha: 0, scale: .85, rotate: -6 },
      { autoAlpha: 1, scale: 1, rotate: -2, duration: .2, ease: "power2.out" }, .45)
    .fromTo([q(".frame"), q(".eyes")], { filter: "sepia(0) contrast(1)" },
      { filter: "sepia(.85) contrast(1.1)", duration: .04 }, .72)
    .fromTo(q(".tbc"), { autoAlpha: 0, xPercent: reduceMotion ? 0 : -130 },
      { autoAlpha: 1, xPercent: 0, duration: .1, ease: "power3.out" }, .74)
    .to(q(".night"), { opacity: .82, duration: .12 }, .88);
});

// 10 — post-credits, for those who scroll past the clouds: the camera comes down from p09's sky to him
// asleep, and his Stand wakes beside him. Out of p08's night: Shadow Runner stands beside him,
// person-sized; the camera starts on its feet by his head and tilts up its body; close on its face;
// it dashes around dodging bullets while he sleeps on; then the camera pushes up into the sky.
scene("stand", (tl, q) => {
  const world = q(".world"), stand = q(".w-stand"), ghosts = [...document.querySelectorAll("#stand .ghosts img")];
  // from p09's parted clouds: the camera comes down out of the sky to him, asleep in the grass
  tl.fromTo(world, { yPercent: 0, xPercent: 0, "--fx": 57 }, { yPercent: -76.2, duration: .11, ease: "power2.inOut" }, 0)
    // ...and the Stand materialises beside him (silhouette -> inked), person-sized
    .fromTo(stand, { autoAlpha: 0, filter: "brightness(0)" }, { autoAlpha: 1, filter: "brightness(1)", duration: .07 }, .1)
    .fromTo(q(".stand-shadow"), { scaleX: .3, autoAlpha: 0 }, { scaleX: 1, autoAlpha: 1, duration: .05 }, .1)
    .fromTo("#stand .dodo span", { autoAlpha: 0, scale: 2 }, { autoAlpha: 1, scale: 1, duration: .04, stagger: .02, ease: "back.out(2)" }, .12)
    // tilt from its feet by his head all the way up to its head
    .to(world, { yPercent: -7.1, xPercent: portrait ? 0 : -32, "--fx": 90, duration: .17, ease: "power1.inOut" }, .15)
    .to(q(".dodo"), { autoAlpha: 0, duration: .04 }, .24)
    .fromTo(q(".stand-name"), { autoAlpha: 0, x: 30 }, { autoAlpha: 1, x: 0, duration: .05, ease: "power2.out" }, .27)
    // close on its face
    .fromTo(q(".face"), { autoAlpha: 0, scale: 1.25 }, { autoAlpha: 1, scale: 1, duration: .05, ease: "power2.out" }, .34)
    .fromTo(q(".speed"), { opacity: 0 }, { opacity: 1, duration: .05 }, .34)
    .to(q(".stand-name"), { autoAlpha: 0, duration: .03 }, .34)
    .set([stand, q(".stand-shadow")], { autoAlpha: 0 }, .4)                       // it leaves its post
    .to(q(".face"), { autoAlpha: 0, duration: .03 }, .5)
    // the knife shot (wide: him asleep in the field). Knives fly in at him...
    .fromTo(q(".field"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .02 }, .5)
    .fromTo(q(".field"), { scale: 1.04 }, { scale: 1.12, duration: .32, ease: "none" }, .5)
    .to(q(".speed"), { opacity: 0, duration: .02 }, .5);
  // knives (all drawn pointing right): each is rotated to its direction of flight, measured in screen px
  const knives = [...document.querySelectorAll("#stand .knife")];
  const box = q(".sframe").getBoundingClientRect(), W = box.width || 16, H = box.height || 9;
  const aim = (x0, y0, x1, y1) => Math.atan2((y1 - y0) * H, (x1 - x0) * W) * 180 / Math.PI;
  const from = [[112, -8], [-12, 4], [114, 46], [-14, 60]];     // thrown from off-frame [left %, top %]
  const near = [[58, 52], [42, 50], [60, 60], [41, 62]];        // just short of him (he's at the centre)
  const hit  = [[53, 36], [46, 40], [55, 48], [45, 52]];        // ...at the Stand, now in front of him
  const away = [[118, -20], [-22, -14], [120, 96], [-20, 108]]; // knocked away
  // Every leg is a fromTo with explicit start AND end values. A plain .to() records its start the first
  // time it plays; after a fast scroll or a jump that can be a stale spot, and the knife replays from
  // the wrong place on later scrolls.
  knives.forEach((k, i) => {
    const [x, y] = from[i], [nx, ny] = near[i], [hx, hy] = hit[i], [ax, ay] = away[i];
    const r1 = aim(x, y, nx, ny), r2 = aim(nx, ny, hx, hy) + (i % 2 ? -8 : 8), r3 = r2 + 540 + i * 90;
    const at = { left: `${nx}%`, top: `${ny}%`, rotation: r1, scale: 1 };
    const atHit = { left: `${hx}%`, top: `${hy}%`, rotation: r2, scale: 1.6 };
    const leg = { xPercent: -50, yPercent: -50, autoAlpha: 1, immediateRender: false };
    tl.fromTo(k, { ...leg, left: `${x}%`, top: `${y}%`, rotation: r1, scale: .6 },
        { ...leg, ...at, duration: .08 - i * .01, ease: "none" }, .52 + i * .01)          // ends at .60
      // the Stand is in the way now: they come at it, towards the camera
      .fromTo(k, { ...leg, ...at }, { ...leg, ...atHit, duration: .06 + i * .008, ease: "power1.in" }, .60)   // no pause
      .fromTo(k, { ...leg, ...atHit },
        { ...leg, left: `${ax}%`, top: `${ay}%`, rotation: r3, scale: 1.1, duration: .05, ease: "power2.out" }, .66 + i * .008)
      .set(k, { autoAlpha: 0 }, .74);
  });
  tl.fromTo(q(".shu"), { autoAlpha: 0, scale: .5 }, { autoAlpha: 1, scale: 1, duration: .02, ease: "back.out(2)" }, .53)
    .to(q(".shu"), { autoAlpha: 0, duration: .02 }, .6)
    // the Stand dashes in front of him — nearer the camera, so much bigger than him
    .fromTo(q(".dash"), { autoAlpha: 0, xPercent: -120, scale: .9 }, { autoAlpha: 1, xPercent: -55, scale: 1, duration: .04, ease: "power3.out" }, .6)
    .fromTo(q(".speed"), { opacity: 0 }, { opacity: 1, duration: .03 }, .6)
    .fromTo(ghosts, { left: i => (i ? "100%" : "-60%"), xPercent: -55, autoAlpha: .4 }, { left: "50%", autoAlpha: .4, duration: .04, ease: "power2.out", immediateRender: false }, .595)
    .to(ghosts, { autoAlpha: 0, duration: .015 }, .635)
    .fromTo(q(".zuba"), { autoAlpha: 0, scale: .4 }, { autoAlpha: 1, scale: 1, duration: .02, ease: "back.out(2.5)" }, .66)
    .to(q(".dash"), { x: 10, duration: .005, repeat: 5, yoyo: true, ease: "none" }, .66)       // the hit
    .to(q(".zuba"), { autoAlpha: 0, duration: .03 }, .77)
    .to(q(".speed"), { opacity: 0, duration: .04 }, .78)
    // he sleeps on, the Stand on guard. THE END…?
    .fromTo(q(".the-end"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .06 }, .84)
    .fromTo(q(".end-title"), { scale: 1.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: .05, ease: "back.out(1.8)" }, .85)
    .fromTo(q(".again"), { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .05 }, .9);
});

// GATE — the first time a visitor reaches the clouds going down, the page holds there (all four links
// and 「…ゴゴゴ ↓」 showing), however fast they came: a trackpad glide or phone flick can't carry them past
// the about "ending" into the post-credits scene. A fresh scroll after the flick has died continues.
const GATE_AT = .82;                                   // s9 progress: labels + hint are up
let gatePassed = location.search.includes("nogate");   // ?nogate: skip it (debugging)
const s9 = document.getElementById("s9");
const gateY = () => s9.offsetTop + (s9.offsetHeight - innerHeight) * GATE_AT;
ScrollTrigger.create({
  trigger: s9, start: () => `top+=${(s9.offsetHeight - innerHeight) * GATE_AT} top`,
  onEnter: () => { if (!gatePassed && !reduceMotion) hold(); else gatePassed = true; },
});
function hold() {
  gatePassed = true;
  const y = gateY(), root = document.documentElement;
  if (lenis) { lenis.scrollTo(y, { immediate: true, force: true }); lenis.stop(); }
  root.classList.add("hold");                          // stops wheel/trackpad and most touch momentum
  window.scrollTo(0, y);
  const pin = () => { if (Math.abs(scrollY - y) > 1) window.scrollTo(0, y); };   // iOS flick momentum
  addEventListener("scroll", pin, { passive: true });
  let t;
  const events = ["wheel", "touchmove", "keydown"];
  const release = () => {
    root.classList.remove("hold"); lenis?.start();
    removeEventListener("scroll", pin);
    events.forEach(e => removeEventListener(e, quiet));
  };
  const quiet = () => { clearTimeout(t); t = setTimeout(release, 450); };   // input stopped: let go
  events.forEach(e => addEventListener(e, quiet, { passive: true }));
  quiet();
}

// read the comic again: back to page one (smoothly, unless the visitor prefers less motion)
document.querySelector("#stand .again").addEventListener("click", () => {
  gatePassed = false;                                  // a new read stops at the clouds again
  if (lenis) lenis.scrollTo(0, { duration: 3 });
  else window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
});

// 09 — sky drifts with its clouds; labels pop onto four of them (About Me, Music Video, Résumé, Contact).
// Opens in p08's night, which lifts into morning. The about "ending"; a faint 「…ゴゴゴ」 hints that there's more below (the Stand post-credits scene).
scene("s9", (tl, q) => {
  // no wipe (it left the screen blank at the hand-over): the sky is there from the first pixel, still
  // dark from p08's night, and morning comes up
  tl.fromTo(q(".dawn"), { opacity: .82 }, { opacity: 0, duration: .16, ease: "power1.in" }, 0);
  // desktop: the clouds ride the sky's drift; portrait: the sky pans behind clouds laid out on screen
  tl.fromTo(portrait ? q(".sky") : [q(".sky"), q(".clouds")], { scale: 1.18, xPercent: -5 }, { scale: 1.08, xPercent: 5 }, 0);
  pan(tl, q(".frame"), [[0, 45], [0, 62, 1]]);
  tl
    .fromTo("#s9 .cloud span", { autoAlpha: 0, scale: .4 },
      { autoAlpha: 1, scale: 1, duration: .1, stagger: .04, ease: "back.out(2)" }, .3)
    .fromTo(q(".cloud-caption"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .1 }, .55)
    .fromTo(q(".egg-hint"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .06 }, .74)
    // (the page holds here on the first visit — see GATE below.) Then the clouds part (散开) and the
    // sky tilts down, towards the ground where the Stand scene picks up.
    .to(["#s9 .cloud span", q(".cloud-caption"), q(".egg-hint")], { autoAlpha: 0, duration: .04 }, .86)
    .to(q('[data-open="dlg-about"]'),   { xPercent: -95, yPercent: 8,   autoAlpha: 0, duration: .13, ease: "power1.in" }, .87)
    .to(q('[data-open="dlg-mv"]'),      { xPercent: -15, yPercent: -140, autoAlpha: 0, duration: .13, ease: "power1.in" }, .87)
    .to(q('[data-open="dlg-resume"]'),  { xPercent: 95,  yPercent: 6,   autoAlpha: 0, duration: .13, ease: "power1.in" }, .87)
    .to(q('[data-open="dlg-contact"]'), { xPercent: 10,  yPercent: 220, autoAlpha: 0, duration: .13, ease: "power1.in" }, .87)
    .to(q(".sky"), { yPercent: -7, duration: .13, ease: "power1.in" }, .87);
});

initOverlays({
  onOpen() { player.pause(150); lenis?.stop(); document.documentElement.classList.add("modal-open"); },
  onClose() { lenis?.start(); document.documentElement.classList.remove("modal-open"); },
});

// music never follows the visitor out of p02, and never resumes on its own
ScrollTrigger.create({ trigger: "#s2", start: "top top", end: "bottom bottom",
  onLeave: () => player.pause(), onLeaveBack: () => player.pause() });

// phones: stopping between two scenes eases to the nearer one (never mid-animation; js/snap.js)
if (touch) {
  const scenes = [...document.querySelectorAll(".scene")];
  ScrollTrigger.create({
    start: 0, end: "max",
    snap: {
      snapTo: value => {
        const max = ScrollTrigger.maxScroll(window);
        const stage = scenes[0].querySelector(".stage").offsetHeight;
        const g = gaps(scenes.map(el => [el.offsetTop, el.offsetHeight]), stage);
        return snapTarget(value * max, g) / max;
      },
      duration: { min: .25, max: .6 }, delay: .12, ease: "power2.inOut",
    },
  });
}

// battery: only scenes on (or touching) the screen are "live". CSS pauses the looping animations
// (ゴゴゴ, floating clouds, swipe hint…) and drops will-change GPU layers everywhere else.
document.querySelectorAll(".scene").forEach(el => ScrollTrigger.create({
  trigger: el, start: "top bottom", end: "bottom top", toggleClass: { targets: el, className: "live" },
}));

addEventListener("load", () => ScrollTrigger.refresh());
