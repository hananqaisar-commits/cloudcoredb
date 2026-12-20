import * as THREE from "three";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createRackKit, rackHeight } from "./rack.js";
import { staticRack } from "./rack-panels.js";

gsap.registerPlugin(ScrollTrigger);

export const SCENE_TIMING = Object.freeze({
  intro: 0, exploded: 1.15, assembled: 2.2, scale: 3.05,
  vms: 5.05, regions: 6.25, final: 7.45, end: 8.4
});
export const LANDING_CONFIG = Object.freeze({
  rackCount: 24, storagePerRackTb: 24, vmsPerRack: 12, mobileRackCount: 8
});

const styles = getComputedStyle(document.documentElement);
const color = name => styles.getPropertyValue("--" + name).trim();
const palette = {
  burgundy: color("burgundy"), olive: color("olive"), led: color("olive-light")
};
const regions = [
  { name: "Lahore", code: "LHE" },
  { name: "Islamabad", code: "ISB" },
  { name: "Karachi", code: "KHI" }
];
const pin = document.querySelector("#story-pin");
const canvas = document.querySelector("#rack-canvas");
const loader = document.querySelector("#story-loader");
const blocks = [...document.querySelectorAll("[data-scene]")];
const markers = [...document.querySelectorAll("[data-zone-label]")];
const steps = [...document.querySelectorAll("[data-step]")];
const vmCounter = document.querySelector("#vm-counter");
const rackCounter = document.querySelector("#scale-racks");
const storageCounter = document.querySelector("#scale-storage");
const caption = document.querySelector("#caption-text");
const progress = document.querySelector("#story-progress-fill");
const cue = document.querySelector("#scroll-cue");
const tooltip = document.querySelector("#rack-tooltip");
const leaderLayer = document.querySelector("#part-leaders");
const mobile = matchMedia("(max-width: 700px)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const point = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const { rackCount, mobileRackCount, vmsPerRack, storagePerRackTb } = LANDING_CONFIG;
const mix = THREE.MathUtils.lerp;
const smooth = t => THREE.MathUtils.smoothstep(t, 0, 1);
const initialState = { turn: 0, open: 0, fleet: 0, count: 1, zones: 0, final: 0, power: 0 };
const state = { ...initialState };
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 160);
let width, height, total, kit, racks, grid, renderer;
let master, lenis, captions, active, hovered;
let visible = true;
let dirty = true;
let lastCount;

function makeLeaders() {
  for (const part of kit.hero.parts) {
    const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    const number = String(leaderLayer.childElementCount + 1).padStart(2, "0");
    group.innerHTML = '<path/><circle r="3"/><g><circle r="12"/><text y="3.5">' + number + '</text></g>';
    leaderLayer.append(group);
    part.leader = group;
  }
}

function initScene() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const key = new THREE.DirectionalLight(0xfffcf6, 2.42);
  key.position.set(-4, 9, 7);
  const rim = new THREE.DirectionalLight(0xfff7ed, 1.75);
  rim.position.set(4, 5, -6);
  scene.add(key, rim, new THREE.HemisphereLight(0xfffffd, 0xc7b8a3, 2.36));
  grid = new THREE.GridHelper(52.8, 24, palette.burgundy, palette.burgundy);
  grid.position.y = -.045;
  grid.material.transparent = true;
  grid.material.depthWrite = false;
  scene.add(grid);
  kit = createRackKit(palette, vmsPerRack);

  makeLeaders();
  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  racks = Array.from({ length: Math.max(rackCount, mobileRackCount) }, (_, i) => {
    const group = new THREE.Group();
    const shell = i === 0 ? kit.hero.group : kit.copy.clone();
    const hit = new THREE.Mesh(kit.bounds, invisible);
    const vm = kit.vm.clone();
    const shadow = kit.footprint.clone();
    group.add(shell, shadow, hit, vm);
    scene.add(group);
    const rack = { group, hit, vm, size: i ? 0 : 1, load: 0 };
    hit.userData.index = i;
    return rack;
  });
}

function layoutFleet() {
  total = mobile.matches ? mobileRackCount : rackCount;
  const columns = mobile.matches ? 3 : 6;
  const rows = Math.ceil(total / columns);
  const cells = Array.from({ length: total }, (_, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = col - (columns - 1) / 2;
    const z = row - (rows - 1) / 2;
    // Keep each area's neighbours together throughout the split. The entire
    // left third slides left, then the back and front rows fan out as groups.
    const boundary = mobile.matches ? 5 : total / 2;
    const zone = col < columns / 3 ? 0 : i < boundary ? 1 : 2;
    return { x: x * 2.24, z: z * 2.05, zone, distance: x*x + z*z };
  }).sort((a, b) => a.distance - b.distance || b.z - a.z);

  const spread = mobile.matches ? 3.58 : 4.95;
  const back = mobile.matches ? -5.35 : -6.88;
  const centers = [[-spread, back], [spread, back], [0, -back]];
  regions.forEach((region, i) => {
    const [u, v] = centers[i];
    region.anchor = new THREE.Vector3((v + u) * Math.SQRT1_2, 0, (v - u) * Math.SQRT1_2);
    const members = cells.filter(cell => cell.zone === i);
    const xs = members.map(cell => cell.x);
    const zs = members.map(cell => cell.z);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    members.forEach((cell, local) => {
      const rack = racks[cells.indexOf(cell)];
      rack.grid = cell;
      rack.region = region;
      rack.id = region.code + "-" + String(local + 1).padStart(2, "0");
      rack.zone = { x: cell.x - cx + region.anchor.x, z: cell.z - cz + region.anchor.z };
    });
  });
  racks.forEach((rack, i) => {
    rack.group.visible = i === 0;
    rack.size = i ? 0 : 1;
    rack.load = 0;
  });
  steps.forEach(step => { step.hidden = Number(step.textContent) > total; });
  document.querySelector("#fleet-limit").textContent = total;
  document.querySelectorAll("[data-storage]").forEach(node => { node.textContent = storagePerRackTb; });
  document.querySelectorAll("[data-vms]").forEach(node => { node.textContent = vmsPerRack; });
  document.querySelector("#story-description").textContent =
    `One rack scales to ${total} racks with ${total * storagePerRackTb} TB and ${total * vmsPerRack} virtual machines across Lahore, Islamabad and Karachi.`;
  captions = [
    [0, "intro", `Single rack · ${storagePerRackTb} TB`],
    [SCENE_TIMING.exploded, "explode", "Eight rack systems"],
    [SCENE_TIMING.assembled, "capacity", `1 rack · ${storagePerRackTb} TB`],
    [SCENE_TIMING.scale, "scale", `Scaling capacity · 1 to ${total} racks`],
    [SCENE_TIMING.vms, "vms", `Virtual machines · up to ${total * vmsPerRack}`],
    [SCENE_TIMING.regions, "regions", "Lahore · Islamabad · Karachi"],
    [SCENE_TIMING.final, "final", "CloudCoreDB · ready to grow"]
  ];
  active = null;
}

function resize() {
  width = pin.clientWidth;
  height = pin.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(width, height, false);
  clearHover();
  dirty = true;
}

function frameScene() {
  const { open, fleet, zones, final } = state;
  const phone = mobile.matches && height > 520;
  const compact = height <= 520;
  const top = phone ? Math.min(height * .42, 345) : compact ? 65 : 105;
  const bottom = height - (phone ? 56 : compact ? 30 : 62);
  const area = Math.max(100, bottom - top);
  const room = width * (phone ? .89 : .475);
  // Start almost square to the network panel. Rise to true isometric
  // as the trays lock, keeping the projected rack centred through the turn.
  const yaw = mix(.28, Math.PI / 4, state.turn);
  const pitch = mix(.061, Math.asin(1 / Math.sqrt(3)), state.turn);
  const up = Math.sin(pitch);
  const flat = Math.cos(pitch);
  camera.position.set(Math.sin(yaw) * flat, up, Math.cos(yaw) * flat).multiplyScalar(54);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const projected = rackHeight * flat + (1.86 * Math.sin(yaw) + 1.57 * Math.cos(yaw)) * up;
  const single = Math.min(room / 2.72, area / (projected + .32));
  const exploded = Math.min(room / 5.3, area / (projected + 1.71 * flat + .46));
  const gridFit = Math.min(room / (mobile.matches ? 9.45 : 15.8), area / (mobile.matches ? 8.75 : 12.75));
  const regionsFit = Math.min(room / (mobile.matches ? 13.4 : 19.1), area / (mobile.matches ? 15.4 : 17.65));
  const zoom = mix(mix(single, exploded, open), mix(gridFit, regionsFit, zones), fleet) * (1 - .04 * final);
  const centerX = width * (phone ? .5 : .715) + zoom * (.075 * open);
  const centerY = (top + bottom) / 2 + zoom * (rackHeight * flat / 2 + (.854 * flat - .52 * up) * open) + 9 * zones;
  camera.left = -centerX / zoom;
  camera.right = (width - centerX) / zoom;
  camera.top = centerY / zoom;
  camera.bottom = (centerY - height) / zoom;
  camera.updateProjectionMatrix();
  grid.visible = fleet > 0;
  grid.material.opacity = fleet * .078;
  return zoom;
}

function project(anchor, group) {
  point.copy(anchor);
  if (group) group.localToWorld(point);
  point.project(camera);
  return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 };
}

function labelHardware() {
  const opacity = mobile.matches ? 0 : smooth((state.open - .89) / .11);
  leaderLayer.style.opacity = opacity;
  if (!opacity) return;
  const parts = kit.hero.parts;
  const anchors = parts.map(part => project(part.anchor, part.group));
  const first = anchors[0];
  const last = anchors.at(-1);
  const start = Math.min(first.x - 35, Math.max(width * .502, first.x - Math.min(width * .09, 139)));
  // Evenly space the badges on short screens where 1U tray labels would touch.
  const compact = smooth((365 - (last.y - first.y)) / 90);
  parts.forEach((part, i) => {
    const { x, y } = anchors[i];
    const labelY = mix(y, mix(first.y, last.y, i / (parts.length - 1)), compact);
    const [path, dot, badge] = part.leader.children;
    path.setAttribute("d", `M ${start} ${labelY} H ${start + 14} L ${x - 14} ${y} H ${x}`);
    dot.setAttribute("cx", x);
    dot.setAttribute("cy", y);
    badge.setAttribute("transform", `translate(${start} ${labelY}) scale(${1 - compact * .2})`);
  });
}

function updateRacks() {
  const { open, fleet, zones } = state;
  const zoom = frameScene();
  const hero = racks[0];
  kit.hero.body.position.set(.59 * open, 0, -1.06 * open);
  kit.hero.leds.count = Math.round(state.power * kit.hero.leds.instanceMatrix.count);
  let moved = false;
  for (const part of kit.hero.parts) {
    if (part.lastOpen === part.open) continue;
    part.group.position.copy(part.offset).multiplyScalar(part.open);
    part.lastOpen = part.open;
    moved = true;
  }
  if (moved) for (const updateCable of kit.hero.cables) updateCable();
  let running = 0;
  for (let i = 0; i < total; i++) {
    const rack = racks[i];
    rack.group.visible = rack.size > .001;
    if (!rack.group.visible) continue;
    const x = mix(rack.grid.x - hero.grid.x * (1 - fleet), rack.zone.x, zones);
    const z = mix(rack.grid.z - hero.grid.z * (1 - fleet), rack.zone.z, zones);
    rack.group.position.set(x, 0, z);
    rack.group.scale.setScalar(rack.size);
    rack.vm.count = Math.round(rack.load * vmsPerRack);
    rack.vm.visible = rack.vm.count > 0;
    running += rack.vm.count;
  }
  if (Number(vmCounter.textContent) !== running) vmCounter.textContent = String(running).padStart(3, "0");
  labelHardware();
  markers.forEach((marker, i) => {
    marker.style.opacity = smooth((zones - .85) / .15);
    marker.style.visibility = zones > .85 ? "visible" : "hidden";
    if (zones <= .85) return;
    const { x, y } = project(regions[i].anchor);
    const top = y - zoom * (mobile.matches ? 4.86 : 5.61) - 5;
    marker.style.transform = `translate(${x}px, ${top}px) translate(-50%, -100%)`;
  });
}

function updateText() {
  const t = master.time();
  const current = captions.findLast((item) => t >= item[0]);
  if (active !== current[1]) {
    active = current[1];
    caption.textContent = current[2];
    document.querySelector("#scene-index").textContent = "0" + (captions.indexOf(current) + 1) + " / 07";
    for (const block of blocks) {
      const hidden = block.dataset.scene !== active;
      block.setAttribute("aria-hidden", String(hidden));
      block.inert = hidden;
    }
    if (active !== "regions") clearHover();
  }
  cue.classList.toggle("is-hidden", t > .45);
  progress.style.transform = `scaleX(${master.progress()})`;
  if (lastCount !== Math.round(state.count)) {
    const count = Math.round(state.count);
    lastCount = count;
    rackCounter.textContent = String(count).padStart(2, "0");
    storageCounter.textContent = count * storagePerRackTb + " TB";
    const step = steps.findLast(node => Number(node.textContent) <= count);
    steps.forEach(node => node.classList.toggle("is-current", node === step));
  }
}

function clearHover() {
  if (hovered) kit.outline.removeFromParent();
  hovered = null;
  tooltip.hidden = true;
  dirty = true;
}

function pickRack(event) {
  if (mobile.matches || active !== "regions" || state.zones < .99 || event.pointerType === "touch") return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  pointer.set(2 * x / width - 1, 1 - 2 * y / height);
  raycaster.setFromCamera(pointer, camera);
  const [hit] = raycaster.intersectObjects(racks.slice(0, total).map(r => r.hit), false);
  if (!hit) return clearHover();
  const rack = racks[hit.object.userData.index];
  if (hovered !== rack) {
    hovered = rack;
    rack.group.add(kit.outline);
    document.querySelector("#tooltip-id").textContent = rack.id;
    document.querySelector("#tooltip-region").textContent = rack.region.name + " region";
    document.querySelector("#tooltip-vms").textContent = rack.vm.count;
    tooltip.hidden = false;
    dirty = true;
  }
  tooltip.style.left = Math.min(x + 15, width - tooltip.offsetWidth - 10) + "px";
  tooltip.style.top = Math.min(y + 12, height - tooltip.offsetHeight - 10) + "px";
}

function buildTimeline() {
  const { exploded, assembled, scale, vms, regions, final, end } = SCENE_TIMING;
  // All transforms are derived from these values, even on fast direction changes.
  const timeline = gsap.timeline({
    paused: true, defaults: { ease: "power1.inOut" },
    onUpdate: () => { dirty = true; if (hovered) clearHover(); }
  });
  timeline.to(state, { power: 1, duration: .93, ease: "none" }, 0);
  timeline.to(state, { turn: 1, duration: scale - .03, ease: "sine.inOut" }, 0);
  // Lift the roof first and seat it last.
  const parts = kit.hero.parts;
  parts.forEach((part, i) => {
    part.open = 0;
    timeline.to(part, { open: 1, duration: .55, ease: "power2.inOut" }, exploded + .08 + i * .025);
    timeline.to(part, { open: 0, duration: .54, ease: "power2.inOut" }, assembled + (parts.length - 1 - i) * .025);
  });
  timeline.to(state, { open: 1, duration: .65, ease: "power2.inOut" }, exploded + .07)
    .to(state, { open: 0, duration: .63, ease: "power2.inOut" }, assembled + .055)
    .to(state, { fleet: 1, duration: 1.56, ease: "power1.out" }, scale + .08)
    .to(state, { zones: 1, duration: .94, ease: "power2.inOut" }, regions + .02)
    .to(state, { final: 1, duration: end - final }, final);

  const stages = [2, 4, 8, 16, total].filter((n, i, a) => n <= total && a.indexOf(n) === i);
  const interval = (vms - scale - .56) / stages.length;
  stages.forEach((count, i) => {
    const previous = stages[i - 1] || 1;
    const start = scale + .17 + interval * i;
    for (let j = previous; j < count; j++) {
      const stagger = .21 * (j - previous) / (count - previous);
      timeline.to(racks[j], { size: 1, duration: .42, ease: "power2.out" }, start + stagger);
    }
    timeline.to(state, { count, duration: interval, ease: "power1.inOut" }, start);
  });
  for (let i = 0; i < total; i++) {
    timeline.to(racks[i], { load: 1, duration: .56, ease: "power2.out" }, vms + .05 + i * .48 / total);
  }

  captions.forEach(([at, name], i) => {
    const block = blocks.find(el => el.dataset.scene === name);
    const next = captions[i + 1];
    gsap.set(block, { autoAlpha: i ? 0 : 1, "--drift": "0px" });
    if (i) timeline.fromTo(block, { autoAlpha: 0, "--drift": "14px" },
      { autoAlpha: 1, "--drift": "0px", duration: .20, ease: "power1.out" }, at - .014);
    if (next) timeline.to(block, { autoAlpha: 0, "--drift": "-10px", duration: .16 }, next[0] - .151);
  });
  return timeline;
}

function configure() {
  // Removing a pin temporarily shortens the document. Restore the same
  // position in the story (or the content below it) after rebuilding.
  const previous = master?.scrollTrigger;
  const previousProgress = previous?.progress;
  const belowPin = previous ? Math.max(0, window.scrollY - previous.end) : 0;
  previous?.kill();
  master?.kill();
  lenis?.destroy();
  lenis = null;
  clearHover();
  layoutFleet();
  Object.assign(state, initialState);
  resize();
  master = buildTimeline();
  if (reduced.matches) {
    // A sequence of stills retains the complete story without camera motion.
    const stills = captions.map((_, i) => (captions[i + 1]?.[0] ?? SCENE_TIMING.end + .18) - .18);
    const selectStill = trigger => {
      const index = captions.findLastIndex(([at]) => at <= trigger.progress * SCENE_TIMING.end);
      master.time(stills[index]);
    };
    master.scrollTrigger = ScrollTrigger.create({
      trigger: ".scroll-story", pin, start: "top top", end: () => "+=" + innerHeight * 6,
      onUpdate: selectStill, onRefresh: selectStill
    });
    selectStill(master.scrollTrigger);
  } else {
    // Lenis owns wheel inertia. Native touch keeps the device's own momentum.
    lenis = new Lenis({ autoRaf: false, lerp: .105, smoothWheel: true, syncTouch: false, wheelMultiplier: .92, anchors: true });
    lenis.on("scroll", ScrollTrigger.update);
    ScrollTrigger.create({
      trigger: ".scroll-story", pin, start: "top top", end: () => "+=" + innerHeight * 8,
      animation: master, scrub: true, anticipatePin: 1
    });
  }
  ScrollTrigger.refresh();
  lenis?.resize();
  if (previous) {
    const { start, end } = master.scrollTrigger;
    const top = mix(start, end, previousProgress) + belowPin;
    if (lenis) lenis.scrollTo(top, { immediate: true });
    else window.scrollTo({ top, behavior: "instant" });
    ScrollTrigger.update();
  }
}

function tick(time) {
  lenis?.raf(time * 1000);
  if (!dirty || !visible || document.hidden) return;
  dirty = false;
  updateRacks();
  updateText();
  renderer.render(scene, camera);
}

function boot() {
  try {
    initScene();
  } catch (error) {
    console.warn("Could not initialize the 3D rack.", error);
    document.body.classList.add("static-story");
    blocks.forEach(block => block.setAttribute("aria-hidden", String(block.dataset.scene !== "final")));
    loader.classList.add("is-ready");
    document.querySelector(".scene-fallback").replaceChildren(staticRack(palette));
    return;
  }
  document.body.classList.add("webgl-ready");
  configure();
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    dirty = true;
  });
  observer.observe(pin);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(pin);
  canvas.addEventListener("pointermove", pickRack, { passive: true });
  canvas.addEventListener("pointerleave", clearHover);
  mobile.addEventListener("change", configure);
  reduced.addEventListener("change", configure);
  document.addEventListener("visibilitychange", () => { dirty = true; });
  window.addEventListener("pageshow", () => { dirty = true; });
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add(tick);
  renderer.compile(scene, camera);
  if (!reduced.matches && window.scrollY === 0) {
    const reveal = { ink: 0 };
    gsap.to(reveal, {
      ink: 1, duration: .86, ease: "power1.out",
      onUpdate: () => {
        kit.hero.draw(reduced.matches ? 1 : reveal.ink);
        dirty = true;
      }
    });
  }
  loader.classList.add("is-ready");
  tick(0);
}

function bindLandingActions() {
  const plaqueButton = document.querySelector("#copy-demo-link");
  const plaqueAddress = document.querySelector("#plaque-demo-address");
  const plaqueStatus = document.querySelector("#plaque-copy-status");
  const shareUrl = `${window.location.origin}${window.location.pathname}`;
  plaqueAddress.textContent = shareUrl;

  plaqueButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      plaqueButton.classList.add("is-copied");
      plaqueStatus.textContent = "CloudCoreDB landing page link copied.";
      document.querySelector(".plaque-hint-click").textContent = "Address copied";
      window.setTimeout(() => {
        plaqueButton.classList.remove("is-copied");
        document.querySelector(".plaque-hint-click").textContent = "Click to copy";
      }, 1800);
    } catch {
      plaqueStatus.textContent = "Clipboard access is unavailable in this browser.";
    }
  });

  const subscribeForm = document.querySelector("#subscribe-form");
  subscribeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    document.querySelector("#subscribe-feedback").textContent = "This preview does not send or store email addresses yet.";
  });
}

bindLandingActions();
boot();
