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

// 09 — sky drifts with its clouds; labels pop onto four of them (About me, Music video, Résumé, Contact)
scene("s9", (tl, q) => {
  wipe(tl, [q(".frame"), q(".cloud-layer")], "inset(0 0 100% 0)");
  // desktop: the clouds ride the sky's drift; portrait: the sky pans behind clouds laid out on screen
  tl.fromTo(portrait ? q(".sky") : [q(".sky"), q(".clouds")], { scale: 1.18, xPercent: -5 }, { scale: 1.08, xPercent: 5 }, 0);
  pan(tl, q(".frame"), [[0, 45], [0, 62, 1]]);
  tl
    .fromTo("#s9 .cloud span", { autoAlpha: 0, scale: .4 },
      { autoAlpha: 1, scale: 1, duration: .1, stagger: .04, ease: "back.out(2)" }, .3)
    .fromTo(q(".cloud-caption"), { autoAlpha: 0 }, { autoAlpha: 1, duration: .1 }, .55);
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

addEventListener("load", () => ScrollTrigger.refresh());
