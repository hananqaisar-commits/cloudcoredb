import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { devices, frame, looms, rackPanels } from "./rack-panels.js";

const unit = 1 / 384;
const width = frame.w * unit;
export const rackHeight = frame.h * unit;
const depth = frame.d * unit;
const faceZ = depth / 2 + .004;
const faceX = x => (frame.rail + x - frame.w / 2) * unit;
const faceY = y => rackHeight - y * unit;
const edge = "#33241d";

function finish(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map });
}

function surface(group, material, w, h, x, y, z, side = "front") {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  plane.position.set(x, y, z);
  if (side === "top") plane.rotation.x = -Math.PI / 2;
  if (side === "right") plane.rotation.y = Math.PI / 2;
  group.add(plane);
}

// Batch the metal and its outlines separately for each moving assembly.
function metalwork(group, build) {
  const faces = [];
  const edges = [];
  function box(x, y, z, w, h, d, color, outline = true) {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const normal = geometry.attributes.normal;
    const colors = [];
    const paint = new THREE.Color(color);
    for (let i = 0; i < normal.count; i++) {
      const light = normal.getY(i) > 0 ? 1.12 : normal.getZ(i) > 0 ? 1 : .66;
      colors.push(paint.r * light, paint.g * light, paint.b * light);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    faces.push(geometry);
    if (outline) edges.push(new THREE.EdgesGeometry(geometry));
  }
  build(box);
  group.add(new THREE.Mesh(mergeGeometries(faces), new THREE.MeshBasicMaterial({
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  })));
  const ink = new THREE.LineSegments(mergeGeometries(edges), new THREE.LineBasicMaterial({ color: edge }));
  group.add(ink);
  return ink.geometry;
}

// The sleeve enters each jack straight. Bend only the loose middle of each
// bundle when the trays separate, reusing the same vertex buffers on scroll.
function cableBundle(group, parts, loom, material) {
  const start = parts.find(p => p.name === loom.from).group.position;
  const end = parts.find(p => p.name === loom.to).group.position;
  const wires = [];
  const y = faceY(loom.y);
  const endY = faceY(loom.endY);
  const z = faceZ + .036;
  for (let i = 0; i < loom.count; i++) {
    const x = faceX(loom.x + loom.step * i);
    const endX = faceX(loom.endX + loom.step * i);
    const reach = z + (loom.slack + 5 * i) * unit;
    const cross = loom.from === "router";
    const middle = (y + endY) / 2 - (cross ? (i - 1.5) * .028 : 0);
    const bend = cross ? .033 : .094;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x, y - .012, z + .04),
      new THREE.Vector3(x, middle + bend, reach - .02),
      new THREE.Vector3(THREE.MathUtils.lerp(x, endX, .3), middle + bend * .26, reach),
      new THREE.Vector3(THREE.MathUtils.lerp(x, endX, .7), middle - bend * .26, reach),
      new THREE.Vector3(endX, middle - bend, reach - .02),
      new THREE.Vector3(endX, endY + .012, z + .04),
      new THREE.Vector3(endX, endY, z)
    ]);
    wires.push(new THREE.TubeGeometry(path, 34, .016, 8, false));
  }
  const geometry = mergeGeometries(wires);
  group.add(new THREE.Mesh(geometry, material));
  const { position, uv } = geometry.attributes;
  const rest = position.array.slice();
  const weight = Float32Array.from({ length: position.count }, (_, i) =>
    THREE.MathUtils.smoothstep(uv.getX(i), .1, .9));
  return () => {
    for (let i = 0; i < position.count; i++) {
      const t = weight[i];
      position.setXYZ(i,
        rest[3*i] + THREE.MathUtils.lerp(start.x, end.x, t),
        rest[3*i+1] + THREE.MathUtils.lerp(start.y, end.y, t),
        rest[3*i+2] + THREE.MathUtils.lerp(start.z, end.z, t));
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}

function heroRack(art, palette) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const lip = frame.lip * unit;
  const rail = frame.rail * unit;
  const trayWidth = width - 2 * rail;
  const lid = finish(art.lid);
  const ivory = "#ffe6c8";
  const steel = "#948d83";
  const lines = [];
  group.add(body);
  lines.push(metalwork(body, box => {
    box(0, lip / 2, 0, width, lip, depth, ivory);
    box(0, rackHeight / 2, -depth / 2 + .025, width - lip, rackHeight - lip * 2, .05, "#393431");
    for (const dir of [-1, 1]) {
      const x = (width - lip) * dir / 2;
      box(x, rackHeight / 2, 0, lip, rackHeight - lip * 2, depth, ivory);
      box(x - dir * .062, rackHeight / 2, .004, .028, rackHeight - lip * 2, depth - .04, "#54463b");
      box(x + .035, rackHeight / 2, faceZ, .006, rackHeight - lip * 2, .001, "#fffaf0", false);
    }
    for (const device of devices) {
      box(0, faceY(device.bottom) - .008, -.02, trayWidth, .021, depth - .07, "#544d47");
    }
    box(0, rackHeight - lip - .019, 0, trayWidth, .037, depth - .02, "#57483a");
    box(0, lip + .019, 0, trayWidth, .037, depth - .02, "#57483a");
  }));
  surface(body, finish(art.side), depth, rackHeight - lip * 2, width / 2 + .001, rackHeight / 2, 0, "right");

  const parts = devices.map(({ name, top, bottom }, index) => {
    const part = new THREE.Group();
    group.add(part);
    const y = faceY((top + bottom) / 2);
    const h = (bottom - top) * unit - .006;
    lines.push(metalwork(part, box => {
      if (name === "cooling") {
        box(0, rackHeight - lip / 2, 0, width, lip, depth, ivory);
        surface(part, finish(art.roof), width, depth, 0, rackHeight + .001, 0, "top");
      }
      box(0, y, .015, trayWidth - .02, h, depth - .08, steel);
      box(0, y, faceZ - .027, trayWidth, h, .052, "#393532");
      surface(part, finish(art.faces[index]), trayWidth, h, 0, y, faceZ);
      surface(part, lid, trayWidth - .026, depth - .13, 0, y + h / 2 + .001, 0, "top");
      for (let i = 0; i < 19; i++) {
        box(trayWidth / 2 - .009, y, -.55 + .027 * i, .004, Math.min(.11, h * .53), .012, "#2b2622", false);
      }
      for (const loom of looms) {
        if (loom.from !== name && loom.to !== name) continue;
        const from = loom.from === name;
        for (let j = 0; j < loom.count; j++) {
          const px = faceX((from ? loom.x : loom.endX) + j * loom.step);
          const py = faceY(from ? loom.y : loom.endY);
          box(px, py, faceZ + .022, .042, .044, .047, "#77414b", false);
        }
      }
    }));
    const lift = devices.length - 1 - index;
    return {
      name, group: part, offset: new THREE.Vector3(-.028 * lift, .244 * lift, .92 + .042 * lift),
      anchor: new THREE.Vector3(-trayWidth / 2, y, faceZ), open: 0
    };
  });
  const jacket = new THREE.MeshPhongMaterial({ color: palette.burgundy, shininess: 24, specular: 0x76545b });
  const cables = looms.map(loom => cableBundle(group, parts, loom, jacket));

  // A single instanced pass powers up the bank of drive activity LEDs.
  const leds = new THREE.InstancedMesh(new THREE.SphereGeometry(.012, 8, 6),
    new THREE.MeshBasicMaterial({ color: "#ebff8f" }), 60);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    const x = faceX(50 + (i % 20) * 26.65);
    const y = faceY(290 + Math.floor(i / 20) * 134);
    leds.setMatrixAt(i, matrix.makeTranslation(x, y, faceZ + .004));
  }
  parts.find(p => p.name === "storage").group.add(leds);

  function draw(progress) {
    for (const line of lines) {
      line.setDrawRange(0, 2 * Math.ceil(progress * line.attributes.position.count / 2));
    }
  }
  return { group, body, parts, cables, leds, draw };
}

export function createRackKit(palette, vmCount) {
  const art = rackPanels(palette);
  const hero = heroRack(art, palette);
  const copy = new THREE.Group();
  surface(copy, finish(art.front), width, rackHeight, 0, rackHeight / 2, depth / 2);
  surface(copy, finish(art.roof), width, depth, 0, rackHeight, 0, "top");
  surface(copy, finish(art.side), depth, rackHeight, width / 2, rackHeight / 2, 0, "right");
  const shadow = finish(art.shadow);
  shadow.transparent = true;
  shadow.depthWrite = false;
  const footprint = new THREE.Group();
  surface(footprint, shadow, 4.2, 3.75, .09, -.01, -.04, "top");
  const bounds = new THREE.BoxGeometry(width, rackHeight, depth).translate(0, rackHeight / 2, 0);
  copy.add(new THREE.LineSegments(new THREE.EdgesGeometry(bounds), new THREE.LineBasicMaterial({ color: edge })));
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(bounds),
    new THREE.LineBasicMaterial({ color: palette.led, transparent: true, depthTest: false }));
  const vm = new THREE.InstancedMesh(new THREE.BoxGeometry(.123, .118, .096),
    new THREE.MeshStandardMaterial({ color: 0x9ba956, emissive: palette.olive, emissiveIntensity: .25 }), vmCount);
  const matrix = new THREE.Matrix4();
  const columns = Math.ceil(vmCount / 2);
  for (let i = 0; i < vmCount; i++) {
    const x = ((i % columns) - (columns - 1) / 2) * .17;
    vm.setMatrixAt(i, matrix.makeTranslation(x, faceY(i < columns ? 1060 : 1164), faceZ + .056));
  }
  return { hero, copy, footprint, outline, bounds, vm };
}
