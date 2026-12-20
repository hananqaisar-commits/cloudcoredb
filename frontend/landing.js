import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import canopy from "./resources/canopy.svg?raw";

gsap.registerPlugin(ScrollTrigger);

// Keep scene order and scroll pacing together. Adjust these values to retime the story.
export const SCENE_TIMING = Object.freeze({
  intro: 0,
  exploded: 1.15,
  assembled: 2.2,
  scale: 3.05,
  vms: 5.05,
  regions: 6.25,
  final: 7.45,
  end: 8.4
});

// Capacity values are the source for the animated counters and the rack/VM scene.
export const LANDING_CONFIG = Object.freeze({
  rackCount: 24,
  storagePerRackTb: 24,
  vmsPerRack: 12,
  mobileRackCount: 8,
  mobileVmsPerRack: 12
});

const COLORS = Object.freeze({
  top: 0xe8c9a8, side: 0x916c4e, frame: 0xc19b77, cable: 0x65232b, ink: 0x453025,
  accent: 0x777b19, led: 0xa4a34a, trim: 0xdcc3a9, paper: 0xfff3e6
});
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const storyPin = document.querySelector("#story-pin");
const canvas = document.querySelector("#rack-canvas");
const loader = document.querySelector("#story-loader");
const copyBlocks = [...document.querySelectorAll("[data-scene]")];
const progressFill = document.querySelector("#story-progress-fill");
const sceneCaption = document.querySelector("#caption-text");
const tooltip = document.querySelector("#rack-tooltip");
const mobileQuery = window.matchMedia("(max-width: 700px)");

let renderer;
let scene;
let camera;
let lenis;
let master;
let storyProgress = 0;
let rafVisible = true;
let activeScene = "intro";
let currentRack = null;
let resizeObserver;
let storyObserver;
let lenisTicker;
let rackCountNode = document.querySelector("#rack-counter");
let storageNode = document.querySelector("#storage-counter");
let scaleRacksNode = document.querySelector("#scale-racks");
let scaleStorageNode = document.querySelector("#scale-storage");
let vmCounterNode = document.querySelector("#vm-counter");

const racks = [];
const lineDrawables = [];
const pickMeshes = [];
const zoneMarkerElements = new Map([...document.querySelectorAll("[data-zone-label]")].map((element) => [element.dataset.zoneLabel, element]));
const zoneMarkerAnchors = {};
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const viewTarget = { x: 0, y: 1.65, z: 0, zoom: 1.78 };
const framing = { intro: 1, closeup: 1 };
const drawState = { progress: 0, entrance: 0 };
const capacityState = { racks: 1, storage: LANDING_CONFIG.storagePerRackTb, vms: 0 };
const projectPoint = new THREE.Vector3();

function makeMaterial(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.26, ...options });
}

function addBox(parent, size, position, color, lineColor = COLORS.ink, lineOpacity = 0.9) {
  const geometry = new THREE.BoxGeometry(...size);
  const material = makeMaterial(color);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  parent.add(mesh);

  const edgeGeometry = new THREE.EdgesGeometry(geometry, 18);
  const lineMaterial = new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: lineOpacity });
  const edge = new THREE.LineSegments(edgeGeometry, lineMaterial);
  edge.position.copy(mesh.position);
  parent.add(edge);
  return { mesh, edge };
}

function addFan(parent, position, color, lineColor, lineOpacity) {
  const geometry = new THREE.CylinderGeometry(0.13, 0.13, 0.035, 12);
  const mesh = new THREE.Mesh(geometry, makeMaterial(color));
  mesh.position.set(...position);
  parent.add(mesh);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: lineOpacity }));
  edge.position.copy(mesh.position);
  parent.add(edge);
  return { mesh, edge };
}

function addPart(rack, name, home, startOffset, build) {
  const group = new THREE.Group();
  group.position.set(home.x, home.y, home.z);
  rack.group.add(group);
  const component = {
    name,
    group,
    home: { ...home },
    exploded: { x: home.x + startOffset.x, y: home.y + startOffset.y, z: home.z + startOffset.z }
  };
  build(group, rack);
  rack.parts.push(component);
  return component;
}

function addInstancedDetails(parent, geometry, material, positions, colorAt) {
  const mesh = new THREE.InstancedMesh(geometry, material, positions.length);
  const instance = new THREE.Object3D();
  positions.forEach((position, index) => {
    instance.position.set(position.x, position.y, position.z);
    instance.updateMatrix();
    mesh.setMatrixAt(index, instance.matrix);
    if (colorAt) mesh.setColorAt(index, new THREE.Color(colorAt(index, position)));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

function addRackLabel(parent, text, position, size = [0.48, 0.05]) {
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 512;
  labelCanvas.height = 96;
  const context = labelCanvas.getContext("2d");
  context.fillStyle = "#FFF3E6";
  context.fillRect(0, 0, labelCanvas.width, labelCanvas.height);
  context.strokeStyle = "#28180E";
  context.lineWidth = 5;
  context.strokeRect(3, 3, labelCanvas.width - 6, labelCanvas.height - 6);
  context.fillStyle = "#28180E";
  context.font = "bold 96px Arial, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text.toUpperCase(), labelCanvas.width / 2, 52, labelCanvas.width - 36);
  const texture = new THREE.CanvasTexture(labelCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(size[0], size[1]),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
  );
  label.position.set(position.x, position.y, position.z);
  parent.add(label);
  return label;
}

// Each bundle follows two existing trays. The plugs and the cable ends share
// the same socket positions, including when the scroll direction reverses.
function addPatchCables(rack, from, to, outputs, inputs, jacket) {
  const plug = new THREE.BoxGeometry(0.05, 0.044, 0.052);
  const boot = makeMaterial(COLORS.cable);
  const plugPositions = (ports) => ports.map(({ x, y }) => ({ x, y, z: 0.669 }));
  addInstancedDetails(from.group, plug, boot, plugPositions(outputs));
  addInstancedDetails(to.group, plug, boot, plugPositions(inputs));

  const uplink = from.name === "router";
  const wires = outputs.map((a, index) => {
    const b = inputs[index];
    const depth = 0.77 + index * 0.004;
    // Route the four longer leads down the vent side, clear of the CPU badges.
    const lane = uplink ? a.x : -0.375 + index * 0.085;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a.x, a.y, 0.69),
      new THREE.Vector3(a.x, a.y - 0.008, 0.735),
      new THREE.Vector3((a.x + lane) / 2, a.y - 0.075, depth),
      new THREE.Vector3(lane, a.y - (uplink ? 0.105 : 0.17), depth),
      new THREE.Vector3(lane, b.y + 0.056, depth),
      new THREE.Vector3(b.x, b.y + 0.005, 0.742),
      new THREE.Vector3(b.x, b.y, 0.69)
    ]);
    return new THREE.TubeGeometry(path, 28, 0.019, 8, false);
  });
  const geometry = mergeGeometries(wires);
  rack.group.add(new THREE.Mesh(geometry, jacket));

  // Only update the two shared vertex buffers while the trays are moving.
  const { position, uv } = geometry.attributes;
  const rest = position.array.slice();
  const weights = Float32Array.from({ length: position.count }, (_, i) =>
    THREE.MathUtils.smoothstep(uv.getX(i), 0.08, 0.92));
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  return () => {
    if (start.equals(from.group.position) && end.equals(to.group.position)) return;
    start.copy(from.group.position);
    end.copy(to.group.position);
    const slack = Math.abs(start.x - end.x) * 0.22;
    for (let i = 0; i < position.count; i++) {
      const t = weights[i];
      position.setXYZ(i,
        rest[3 * i] + THREE.MathUtils.lerp(start.x, end.x, t),
        rest[3 * i + 1] + THREE.MathUtils.lerp(start.y, end.y, t) - slack * 4 * t * (1 - t),
        rest[3 * i + 2] + THREE.MathUtils.lerp(start.z, end.z, t));
    }
    position.needsUpdate = true;
    geometry.computeBoundingSphere();
  };
}

function makeRack(index, hero, isMobile) {
  const group = new THREE.Group();
  group.position.set(2.2, 0, 0);
  scene.add(group);

  const rack = {
    index,
    group,
    hero,
    parts: [],
    lines: [],
    meshes: [],
    vmMesh: null
  };
  const edgeColor = COLORS.ink;
  const edgeOpacity = hero ? 0.98 : 0.86;
  const chassisColor = hero ? COLORS.frame : 0xf3dcca;
  const sidePanelColor = hero ? COLORS.side : 0xedd0bb;
  const componentOffsets = {
    chassis: { x: 0, y: 0, z: -0.24 },
    storage: { x: 0, y: -0.42, z: 0.22 },
    power: { x: -0.78, y: 0.16, z: -0.1 },
    compute: { x: 0.28, y: 0.26, z: 0.2 },
    switch: { x: -0.5, y: 0.4, z: 0.25 },
    router: { x: 0.52, y: 0.4, z: 0.25 },
    firewall: { x: 0, y: 0.72, z: -0.18 },
    cooling: { x: 0, y: 0.64, z: 0.12 }
  };

  addPart(rack, "chassis", { x: 0, y: 0, z: 0 }, componentOffsets.chassis, (part) => {
    addBox(part, [1.7, 0.13, 1.06], [0, 0.1, 0], chassisColor, edgeColor, edgeOpacity);
    addBox(part, [1.7, 0.13, 1.06], [0, 3.43, 0], chassisColor, edgeColor, edgeOpacity);
    for (const x of [-0.78, 0.78]) {
      for (const z of [-0.46, 0.46]) addBox(part, [0.085, 3.28, 0.085], [x, 1.78, z], chassisColor, edgeColor, edgeOpacity);
    }
    addBox(part, [0.075, 3.12, 0.92], [0.82, 1.78, 0], sidePanelColor, edgeColor, edgeOpacity);
    addBox(part, [0.075, 3.12, 0.92], [-0.82, 1.78, 0], sidePanelColor, edgeColor, edgeOpacity);
    addBox(part, [1.58, 3.12, 0.07], [0, 1.78, -0.42], hero ? COLORS.side : 0xebcdb7, edgeColor, edgeOpacity);
    for (const x of [-0.7, 0.7]) addBox(part, [0.045, 3.08, 0.055], [x, 1.78, 0.77], hero ? COLORS.cable : 0xdab39d, edgeColor, edgeOpacity);

    // Evenly spaced mounting holes give the front rails the familiar server-rack profile.
    const railHoleGeometry = new THREE.BoxGeometry(0.018, 0.018, 0.012);
    const railHoleMaterial = makeMaterial(hero ? COLORS.ink : 0xbe907e, { roughness: 0.65, metalness: 0.24 });
    const railHoles = new THREE.InstancedMesh(railHoleGeometry, railHoleMaterial, 42);
    const hole = new THREE.Object3D();
    let holeIndex = 0;
    for (let slot = 0; slot < 21; slot += 1) {
      for (const x of [-0.7, 0.7]) {
        hole.position.set(x, 0.46 + slot * 0.145, 0.807);
        hole.updateMatrix();
        railHoles.setMatrixAt(holeIndex++, hole.matrix);
      }
    }
    railHoles.instanceMatrix.needsUpdate = true;
    part.add(railHoles);
  });

  const networkFace = hero ? COLORS.ink : 0xbd978d;
  const applianceBody = hero ? COLORS.frame : 0xf7e1d0;
  const portGeometry = hero ? new THREE.BoxGeometry(0.073, 0.054, 0.016) : new THREE.BoxGeometry(0.045, 0.065, 0.016);
  const portMaterial = makeMaterial(hero ? COLORS.ink : 0x855f55, { roughness: 0.58, metalness: 0.2 });
  const statusGeometry = new THREE.BoxGeometry(0.028, 0.028, 0.018);
  const statusMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sockets = { compute: [] };
  const portTrim = hero ? makeMaterial(COLORS.frame, { metalness: 0.4 }) : null;
  const addNetworkDevice = (name, y, ports, offset) => {
    return addPart(rack, name, { x: 0, y: 0, z: 0 }, offset, (part) => {
      addBox(part, [1.34, 0.17, 0.72], [0, y, 0.24], applianceBody, edgeColor, edgeOpacity);
      addBox(part, [1.29, 0.135, 0.03], [0, y, 0.617], networkFace, edgeColor, edgeOpacity);
      const stacked = hero && name === "switch";
      const columns = stacked ? ports / 2 : ports;
      const portPositions = Array.from({ length: ports }, (_, port) => ({
        x: hero ? -0.07 + (port % columns) * (0.5 / (columns - 1)) : -0.59 + port * (1.02 / (ports - 1)),
        y: stacked ? y + (port < columns ? 0.033 : -0.033) : y,
        z: 0.641
      }));
      if (hero) {
        sockets[name] = portPositions;
        addInstancedDetails(part, new THREE.BoxGeometry(0.61, 0.132, 0.008), portTrim, [{ x: 0.18, y, z: 0.636 }]);
        addRackLabel(part, name, { x: -0.387, y, z: 0.64 }, [0.496, 0.133]);
      }
      addInstancedDetails(part, portGeometry, portMaterial, portPositions);
      addInstancedDetails(part, statusGeometry, statusMaterial, [
        { x: 0.52, y: y - 0.045, z: 0.642 },
        { x: 0.52, y: y + 0.045, z: 0.642 }
      ], (light) => light === 0 ? COLORS.accent : COLORS.led);
    });
  };

  const networkSwitch = addNetworkDevice("switch", 2.65, 12, componentOffsets.switch);
  const router = addNetworkDevice("router", 2.89, 6, componentOffsets.router);
  addNetworkDevice("firewall", 3.13, 4, componentOffsets.firewall);

  addPart(rack, "storage", { x: 0, y: 0, z: 0 }, componentOffsets.storage, (part) => {
    const shelfYs = [0.31, 0.58, 0.85];
    const driveGeometry = new THREE.BoxGeometry(0.22, 0.12, 0.024);
    const handleGeometry = new THREE.BoxGeometry(0.028, 0.066, 0.018);
    const driveMaterial = makeMaterial(hero ? COLORS.trim : COLORS.paper, { roughness: 0.38, metalness: 0.48 });
    const handleMaterial = makeMaterial(hero ? COLORS.ink : 0xbe907e, { roughness: 0.48, metalness: 0.38 });
    const drivePositions = [];
    const handlePositions = [];

    shelfYs.forEach((y) => {
      addBox(part, [1.36, 0.205, 0.72], [0, y, 0.24], hero ? COLORS.frame : COLORS.trim, edgeColor, edgeOpacity);
      addBox(part, [1.32, 0.17, 0.03], [0, y, 0.617], hero ? COLORS.ink : 0xd3afa2, edgeColor, edgeOpacity);
      for (const x of [-0.48, -0.16, 0.16, 0.48]) {
        drivePositions.push({ x, y, z: 0.641 });
        handlePositions.push({ x: x + 0.075, y, z: 0.657 });
      }
    });
    addInstancedDetails(part, driveGeometry, driveMaterial, drivePositions);
    addInstancedDetails(part, handleGeometry, handleMaterial, handlePositions);
  });

  const compute = addPart(rack, "compute", { x: 0, y: 0, z: 0 }, componentOffsets.compute, (part) => {
    const nodeYs = [1.43, 1.74, 2.05, 2.36];
    const ventGeometry = new THREE.BoxGeometry(0.035, 0.085, 0.016);
    const ventMaterial = makeMaterial(hero ? COLORS.ink : 0x9d776c, { roughness: 0.68, metalness: 0.16 });
    const lightGeometry = new THREE.BoxGeometry(0.026, 0.026, 0.018);
    const lightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const vents = [];
    const lights = [];

    nodeYs.forEach((y, node) => {
      addBox(part, [1.34, 0.26, 0.72], [0, y, 0.24], hero ? COLORS.frame : 0xf8e1ce, edgeColor, edgeOpacity);
      addBox(part, [1.3, 0.22, 0.03], [0, y, 0.617], hero ? COLORS.ink : 0xceaa9a, edgeColor, edgeOpacity);
      if (hero) {
        addRackLabel(part, `CPU ${String(node + 1).padStart(2, "0")}`, { x: 0.212, y, z: 0.64 }, [0.476, 0.148]);
        sockets.compute.push({ x: -0.11, y, z: 0.641 });
      }
      for (let vent = 0; vent < 6; vent += 1) {
        vents.push({ x: hero ? -0.58 + vent * 0.06 : -0.24 + vent * 0.085, y, z: 0.641 });
      }
      lights.push({ x: 0.48, y: y - 0.045, z: 0.642 }, { x: 0.48, y: y + 0.045, z: 0.642 });
    });
    if (hero) {
      addInstancedDetails(part, new THREE.BoxGeometry(0.58, 0.15, 0.008), portTrim,
        nodeYs.map(y => ({ x: -0.34, y, z: 0.636 })));
      addInstancedDetails(part, portGeometry, portMaterial, sockets.compute);
    }
    addInstancedDetails(part, ventGeometry, ventMaterial, vents);
    addInstancedDetails(part, lightGeometry, lightMaterial, lights, (light) => light % 2 === 0 ? COLORS.accent : COLORS.led);
  });

  if (hero) {
    const jacket = new THREE.MeshPhongMaterial({ color: COLORS.cable, shininess: 24, specular: 0x8f5450 });
    // Upper switch ports go to the router. Lower ports feed the CPUs bottom to top.
    const uplinks = addPatchCables(rack, router, networkSwitch, sockets.router.slice(3), sockets.switch.slice(3, 6), jacket);
    const downlinks = addPatchCables(rack, networkSwitch, compute, sockets.switch.slice(6, 10), sockets.compute, jacket);
    rack.updateCables = () => {
      uplinks();
      downlinks();
    };
  }

  addPart(rack, "power", { x: 0, y: 0, z: 0 }, componentOffsets.power, (part) => {
    addBox(part, [0.13, 2.75, 0.12], [-0.69, 1.78, -0.34], hero ? COLORS.ink : 0xdebeaa, edgeColor, edgeOpacity);
    for (let outlet = 0; outlet < 12; outlet += 1) {
      addBox(part, [0.03, 0.025, 0.025], [-0.69, 0.54 + outlet * 0.22, -0.27], hero ? COLORS.ink : 0xba9582, edgeColor, edgeOpacity);
    }
    for (const x of [-0.36, 0.36]) {
      addBox(part, [0.54, 0.18, 0.7], [x, 1.08, 0.24], hero ? COLORS.frame : 0xf7e1d0, edgeColor, edgeOpacity);
      addBox(part, [0.5, 0.14, 0.03], [x, 1.08, 0.617], hero ? COLORS.ink : 0xceaa9a, edgeColor, edgeOpacity);
      addBox(part, [0.045, 0.08, 0.018], [x + 0.17, 1.08, 0.642], hero ? COLORS.ink : 0xa78374, edgeColor, edgeOpacity);
      if (hero) addRackLabel(part, `PSU ${x < 0 ? "A" : "B"}`, { x: x - 0.06, y: 1.08, z: 0.641 }, [0.32, 0.1]);
    }
  });

  addPart(rack, "cooling", { x: 0, y: 0, z: 0 }, componentOffsets.cooling, (part) => {
    addBox(part, [1.58, 0.17, 0.94], [0, 3.63, 0], hero ? COLORS.top : 0xe9c8b0, edgeColor, edgeOpacity);
    for (const x of [-0.48, 0, 0.48]) addFan(part, [x, 3.74, 0], hero ? COLORS.frame : 0xe9cab3, edgeColor, edgeOpacity);
  });

  rack.parts.forEach((part) => {
    part.group.traverse((object) => {
      if (object.isLineSegments) rack.lines.push(object);
      if (object.isMesh && !object.geometry.type.startsWith("Cylinder")) {
        object.userData.rack = rack;
        rack.meshes.push(object);
        pickMeshes.push(object);
      }
    });
  });

  for (const line of rack.lines) {
    if (hero) {
      const vertexCount = line.geometry.attributes.position.count;
      line.geometry.setDrawRange(0, 0);
      lineDrawables.push({ line, vertexCount });
    }
  }

  const cubeCount = isMobile ? LANDING_CONFIG.mobileVmsPerRack : LANDING_CONFIG.vmsPerRack;
  const vmGeometry = sharedVmGeometry;
  const vmMaterial = sharedVmMaterial;
  const vmMesh = new THREE.InstancedMesh(vmGeometry, vmMaterial, cubeCount);
  const dummy = new THREE.Object3D();
  const columns = cubeCount === 24 ? 4 : 3;
  const rows = cubeCount / columns;
  for (let vm = 0; vm < cubeCount; vm += 1) {
    const col = vm % columns;
    const row = Math.floor(vm / columns);
    dummy.position.set((col - (columns - 1) / 2) * 0.27, 0.48 + row * (2.35 / Math.max(1, rows - 1)), 0.76);
    dummy.rotation.set(0.14, (col % 2) * 0.13, 0.04);
    dummy.updateMatrix();
    vmMesh.setMatrixAt(vm, dummy.matrix);
  }
  vmMesh.instanceMatrix.needsUpdate = true;
  vmMesh.scale.setScalar(0.001);
  vmMesh.userData.rack = rack;
  group.add(vmMesh);
  rack.vmMesh = vmMesh;
  rack.group.userData.rack = rack;
  return rack;
}

const sharedVmGeometry = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const sharedVmMaterial = makeMaterial(COLORS.accent, { roughness: 0.67 });

function regionForIndex(index, total) {
  const groupSize = Math.ceil(total / 3);
  const regionIndex = Math.min(2, Math.floor(index / groupSize));
  const regions = [
    { name: "Lahore", code: "LHE", key: "lahore" },
    { name: "Islamabad", code: "ISB", key: "islamabad" },
    { name: "Karachi", code: "KHI", key: "karachi" }
  ];
  const start = regionIndex * groupSize;
  return { ...regions[regionIndex], localIndex: index - start + 1, regionIndex, groupSize };
}

function positionForGrid(index, isMobile) {
  const total = isMobile ? LANDING_CONFIG.mobileRackCount : LANDING_CONFIG.rackCount;
  const columns = isMobile ? 3 : 6;
  const rows = Math.ceil(total / columns);
  const row = Math.floor(index / columns);
  const col = index % columns;
  const spacingX = isMobile ? 1.08 : 1.48;
  const spacingZ = isMobile ? 1.08 : 1.5;
  return {
    x: (col - (columns - 1) / 2) * spacingX,
    y: 0,
    z: (row - (rows - 1) / 2) * spacingZ
  };
}

function positionForZone(rack, isMobile) {
  const clusterIndex = rack.region.regionIndex;
  const mobileCenters = [0, 1.8, 3.6];
  const desktopCenters = [4.4, 7.9, 11.4];
  const center = (isMobile ? mobileCenters : desktopCenters)[clusterIndex];
  const local = rack.region.localIndex - 1;
  const perRegion = isMobile ? [3, 3, 2][clusterIndex] : [8, 8, 8][clusterIndex];
  const cols = perRegion >= 5 ? 3 : 2;
  const row = Math.floor(local / cols);
  const col = local % cols;
  const spacing = isMobile ? 0.66 : 1.18;
  const depth = isMobile ? 0.74 : 1.02;
  const horizontal = center + (col - (cols - 1) / 2) * spacing;
  const verticalDepth = (row - 0.5) * depth;
  const diagonal = Math.SQRT1_2;
  return {
    x: (horizontal + verticalDepth) * diagonal,
    y: 0,
    z: (-horizontal + verticalDepth) * diagonal
  };
}

function setZoneAnchors(isMobile) {
  const centers = isMobile ? [0, 1.8, 3.6] : [4.4, 7.9, 11.4];
  ["lahore", "islamabad", "karachi"].forEach((zone, index) => {
    const horizontal = centers[index] * Math.SQRT1_2;
    zoneMarkerAnchors[zone] = new THREE.Vector3(horizontal, 0.04, -horizontal);
  });
}

// Reuse the same rack models when the screen crosses the mobile breakpoint.
function prepareRacks(isMobile) {
  const count = isMobile ? LANDING_CONFIG.mobileRackCount : LANDING_CONFIG.rackCount;
  for (let index = 0; index < count; index += 1) {
    if (!racks[index]) racks.push(makeRack(index, index === 0, isMobile));
    racks[index].region = regionForIndex(index, count);
  }
  setZoneAnchors(isMobile);
}

function initScene() {
  scene = new THREE.Scene();

  const isMobile = mobileQuery.matches;
  const aspect = storyPin.clientWidth / Math.max(1, storyPin.clientHeight);
  Object.assign(viewTarget, isMobile
    ? { x: 0, y: 4.9, z: 0, zoom: 0.68 }
    : { x: 0, y: 1.65, z: 0, zoom: Math.min(1.78, 1.55 * aspect) });
  camera = new THREE.OrthographicCamera(-5.5 * aspect, 5.5 * aspect, 5.5, -5.5, 0.1, 120);
  camera.position.set(12, 12, 12);
  camera.lookAt(viewTarget.x, viewTarget.y, viewTarget.z);
  camera.zoom = viewTarget.zoom;
  camera.updateProjectionMatrix();

  scene.add(new THREE.HemisphereLight(0xfffbf7, 0xb69588, 2.1));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
  keyLight.position.set(-4, 9, 8);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xfff3e6, 2.15);
  fillLight.position.set(9, 1, -2);
  scene.add(fillLight);

  const grid = new THREE.GridHelper(42, 42, COLORS.frame, COLORS.trim);
  grid.position.y = -0.045;
  grid.material.transparent = true;
  grid.material.opacity = 0;
  grid.material.depthWrite = false;
  scene.add(grid);
  scene.userData.floorGrid = grid;

  prepareRacks(isMobile);
  // A soft contact shadow follows the original rack without adding a base.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const brush = shade.getContext("2d");
  const fade = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, "#453025aa");
  fade.addColorStop(0.38, "#45302565");
  fade.addColorStop(1, "#45302500");
  brush.fillStyle = fade;
  brush.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.1),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false }));
  shadow.rotation.order = "YXZ";
  shadow.rotation.set(-Math.PI / 2, Math.PI / 4, 0);
  shadow.position.set(0.44, 0, -0.28);
  racks[0].group.add(shadow);
  scene.userData.shadow = shadow;
}

function updateCamera() {
  camera.position.set(viewTarget.x + 12, viewTarget.y + 12, viewTarget.z + 12);
  camera.lookAt(viewTarget.x, viewTarget.y, viewTarget.z);
  camera.zoom = viewTarget.zoom;
  camera.clearViewOffset();
  if (framing.closeup === 0) return;

  // Move the orthographic window, keeping the full canvas available for the
  // cable silhouettes and the shadow at both ends of the close-up.
  const width = storyPin.clientWidth;
  const height = storyPin.clientHeight;
  const portrait = mobileQuery.matches && height > 520;
  const openingX = portrait ? 0.5 : 0.733;
  const openingY = portrait ? 0.63 : 0.466;
  camera.updateMatrixWorld();
  const center = projectPoint.set(2.2, 1.91, 0.12).project(camera);
  const dx = (0.5 + center.x / 2 - openingX) * framing.intro;
  const dy = THREE.MathUtils.lerp(mobileQuery.matches ? 0 : 0.06, 0.5 - center.y / 2 - openingY, framing.intro);
  camera.setViewOffset(width, height, dx * width, dy * height * framing.closeup, width, height);
}

function resizeScene() {
  if (!renderer || !camera) return;
  const width = Math.max(1, storyPin.clientWidth);
  const height = Math.max(1, storyPin.clientHeight);
  const aspect = width / height;
  const halfHeight = 5.5;
  camera.left = -halfHeight * aspect;
  camera.right = halfHeight * aspect;
  camera.top = halfHeight;
  camera.bottom = -halfHeight;
  updateCamera();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  if (reduceMotion.matches) renderer.render(scene, camera);
}

function setLineProgress(progress) {
  for (const drawable of lineDrawables) {
    drawable.line.geometry.setDrawRange(0, Math.ceil(drawable.vertexCount * Math.max(progress, drawState.entrance)));
  }
}

function setCopyScene(name) {
  activeScene = name;
  for (const block of copyBlocks) {
    const current = block.dataset.scene === name;
    block.setAttribute("aria-hidden", String(!current));
  }
  if (name !== "regions") clearRackHover();
}

function updateCounters() {
  const rackValue = Math.max(1, Math.round(capacityState.racks));
  const storageValue = Math.round(capacityState.storage);
  const vmValue = Math.round(capacityState.vms);
  rackCountNode.textContent = String(rackValue).padStart(2, "0");
  storageNode.textContent = String(storageValue);
  scaleRacksNode.textContent = String(rackValue).padStart(2, "0");
  scaleStorageNode.textContent = `${storageValue} TB`;
  vmCounterNode.textContent = String(vmValue).padStart(3, "0");

  const milestones = mobileQuery.matches ? [1, 2, 4, 8] : [1, 2, 4, 8, 16, 24];
  const nearest = milestones.reduce((best, value) => Math.abs(value - rackValue) < Math.abs(best - rackValue) ? value : best, 1);
  document.querySelectorAll("[data-step]").forEach((step, index) => {
    step.classList.toggle("is-current", milestones[index] === nearest);
  });
}

function updateSceneStatus(time) {
  const totalRacks = mobileQuery.matches ? LANDING_CONFIG.mobileRackCount : LANDING_CONFIG.rackCount;
  const totalVms = totalRacks * LANDING_CONFIG.vmsPerRack;
  const scenes = [
    [SCENE_TIMING.intro, "intro", "Single rack · 24 TB"],
    [SCENE_TIMING.exploded, "explode", "Seven dedicated rack systems"],
    [SCENE_TIMING.assembled, "capacity", "1 rack · 24 TB"],
    [SCENE_TIMING.scale, "scale", `Scaling capacity · 1 to ${totalRacks} racks`],
    [SCENE_TIMING.vms, "vms", `Virtual machines · up to ${totalVms}`],
    [SCENE_TIMING.regions, "regions", "Lahore · Islamabad · Karachi"],
    [SCENE_TIMING.final, "final", "CloudCoreDB · ready to grow"]
  ];
  let active = scenes[0];
  for (const item of scenes) if (time >= item[0]) active = item;
  if (activeScene !== active[1]) setCopyScene(active[1]);
  sceneCaption.textContent = active[2];
  progressFill.style.transform = `scaleX(${Math.min(1, Math.max(0, time / SCENE_TIMING.end))})`;
  document.querySelector("#scroll-cue").classList.toggle("is-hidden", time > 0.55);
}

function updateZoneMarkers() {
  if (activeScene !== "regions" && activeScene !== "final") return;
  const rect = canvas.getBoundingClientRect();
  for (const [zone, anchor] of Object.entries(zoneMarkerAnchors)) {
    const element = zoneMarkerElements.get(zone);
    if (!element || !anchor) continue;
    projectPoint.copy(anchor).project(camera);
    const x = (projectPoint.x * 0.5 + 0.5) * rect.width;
    const y = (-projectPoint.y * 0.5 + 0.5) * rect.height + (mobileQuery.matches ? 42 : 0);
    element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -115%)`;
  }
}

function clearRackHover() {
  if (currentRack) {
    currentRack.lines.forEach((line) => line.material.color.setHex(COLORS.ink));
    currentRack = null;
  }
  if (tooltip) tooltip.hidden = true;
}

function handlePointerMove(event) {
  if (mobileQuery.matches || activeScene !== "regions" || !renderer) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickMeshes, false);
  const hit = hits.find((result) => result.object.userData.rack?.group.visible);
  const rack = hit?.object.userData.rack;
  if (!rack) {
    clearRackHover();
    return;
  }
  if (currentRack !== rack) {
    clearRackHover();
    currentRack = rack;
    rack.lines.forEach((line) => line.material.color.setHex(COLORS.accent));
  }
  tooltip.hidden = false;
  const { code, localIndex, name } = rack.region;
  document.querySelector("#tooltip-id").textContent = `${code}-${String(localIndex).padStart(2, "0")}`;
  document.querySelector("#tooltip-region").textContent = `${name} region`;
  document.querySelector("#tooltip-vms").textContent = String(LANDING_CONFIG.vmsPerRack);
  const x = Math.min(event.clientX - rect.left + 16, rect.width - 178);
  const y = Math.max(12, Math.min(event.clientY - rect.top + 14, rect.height - 112));
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
}

function handlePointerLeave() { clearRackHover(); }

function makeTimeline(isMobile) {
  const fleet = racks.slice(0, isMobile ? LANDING_CONFIG.mobileRackCount : LANDING_CONFIG.rackCount);
  const fitFleetZoom = () => Math.min(0.68, Math.max(0.28, 5.5 * (storyPin.clientWidth / Math.max(1, storyPin.clientHeight)) / 14.2));
  const finalScale = isMobile ? 0.38 : fitFleetZoom;
  const fleetScale = isMobile ? 0.46 : fitFleetZoom;
  const zoneScale = isMobile ? 0.38 : fitFleetZoom;
  const hero = racks[0];
  const grid = scene.userData.floorGrid;
  gsap.set(copyBlocks, { autoAlpha: 0 });
  gsap.set("[data-scene='intro']", { autoAlpha: 1 });
  gsap.set(".spec-table", { autoAlpha: 1, yPercent: 0 });
  scene.userData.shadow.material.opacity = 1;
  gsap.set(".scene-caption", { autoAlpha: 0 });
  gsap.set(zoneMarkerElements.values ? [...zoneMarkerElements.values()] : [], { autoAlpha: 0 });

  const timeline = gsap.timeline({
    defaults: { ease: "power2.inOut" },
    scrollTrigger: {
      trigger: document.querySelector(".scroll-story"),
      pin: storyPin,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * 8)}`,
      // Lenis supplies the smoothness; direct scrub keeps reversals tied to scroll position.
      scrub: true,
      anticipatePin: 1,
      invalidateOnRefresh: true
    }
  });
  // ScrollTrigger can render/revert the timeline without passing an animation argument.
  timeline.eventCallback("onUpdate", () => {
    // ScrollTrigger may refresh the old layout before the media query fires.
    if (isMobile === mobileQuery.matches) storyProgress = timeline.progress();
    updateSceneStatus(timeline.time());
  });

  if (!reduceMotion.matches) {
    timeline.to(drawState, { progress: 1, duration: 0.86, ease: "none", onUpdate: () => setLineProgress(drawState.progress) }, SCENE_TIMING.intro);
  }
  timeline.to(framing, { intro: 0, duration: 0.63, onUpdate: updateCamera }, SCENE_TIMING.exploded - 0.43);
  timeline.to(framing, { closeup: 0, duration: 0.75, onUpdate: updateCamera }, SCENE_TIMING.scale + 0.15);
  timeline.to(scene.userData.shadow.material, { opacity: 0, duration: 0.5 }, SCENE_TIMING.exploded - 0.35);
  timeline.to(".spec-table", { autoAlpha: 0, yPercent: 12, duration: 0.28 }, SCENE_TIMING.exploded - 0.49);
  timeline.to(".scene-caption", { autoAlpha: 1, duration: 0.22 }, SCENE_TIMING.exploded);
  timeline.to("[data-scene='intro']", { autoAlpha: 0, duration: 0.28 }, SCENE_TIMING.exploded - 0.16);
  timeline.to("[data-scene='explode']", { autoAlpha: 1, duration: 0.32 }, SCENE_TIMING.exploded);
  hero.parts.forEach((part, index) => {
    timeline.to(part.group.position, { ...part.exploded, duration: 0.52, ease: "power2.out" }, SCENE_TIMING.exploded + 0.08 + index * 0.025);
  });

  timeline.to("[data-scene='explode']", { autoAlpha: 0, duration: 0.22 }, SCENE_TIMING.assembled - 0.12);
  hero.parts.forEach((part, index) => {
    timeline.to(part.group.position, { ...part.home, duration: 0.54, ease: "power3.inOut" }, SCENE_TIMING.assembled + index * 0.025);
  });
  timeline.to(viewTarget, {
    zoom: isMobile ? 0.68 : () => Math.min(1.68, 1.55 * (storyPin.clientWidth / Math.max(1, storyPin.clientHeight))),
    x: isMobile ? -0.35 : -1.3,
    y: isMobile ? 4.9 : 1.65,
    z: 0,
    duration: 0.72,
    onUpdate: updateCamera
  }, SCENE_TIMING.assembled);
  timeline.to("[data-scene='capacity']", { autoAlpha: 1, duration: 0.3 }, SCENE_TIMING.assembled + 0.08);

  timeline.to("[data-scene='capacity']", { autoAlpha: 0, duration: 0.24 }, SCENE_TIMING.scale - 0.12);
  timeline.to("[data-scene='scale']", { autoAlpha: 1, duration: 0.3 }, SCENE_TIMING.scale);
  timeline.to(grid.material, { opacity: 0.34, duration: 0.9 }, SCENE_TIMING.scale + 0.1);
  timeline.to(viewTarget, {
    zoom: fleetScale,
    x: isMobile ? -0.35 : 1.4,
    y: isMobile ? 4.9 : 1.55,
    z: isMobile ? 0 : -1.4,
    duration: 1.6,
    onUpdate: updateCamera
  }, SCENE_TIMING.scale + 0.15);
  fleet.forEach((rack, index) => {
    const position = positionForGrid(index, isMobile);
    if (!isMobile) {
      position.x += 4 * Math.SQRT1_2;
      position.z -= 4 * Math.SQRT1_2;
    }
    timeline.to(rack.group.position, { ...position, duration: 1.3, ease: "power2.inOut" }, SCENE_TIMING.scale + 0.2);
  });
  const countStops = isMobile ? [2, 4, LANDING_CONFIG.mobileRackCount] : [2, 4, 8, 16, LANDING_CONFIG.rackCount];
  countStops.forEach((count, index) => {
    const start = SCENE_TIMING.scale + 0.22 + index * 0.4;
    const shown = count;
    const fromIndex = index === 0 ? 1 : countStops[index - 1];
    for (let rackIndex = fromIndex; rackIndex < shown; rackIndex += 1) {
      const rack = racks[rackIndex];
      if (!rack) continue;
      const revealAt = start + Math.min(0.34, (rackIndex - fromIndex) * 0.065);
      timeline.to(rack.group.scale, { x: 1, y: 1, z: 1, duration: 0.42, ease: "power2.out" }, revealAt);
    }
    timeline.to(capacityState, {
      racks: count,
      storage: count * LANDING_CONFIG.storagePerRackTb,
      duration: 0.35,
      ease: "power1.inOut",
      onUpdate: updateCounters
    }, start);
  });

  timeline.to("[data-scene='scale']", { autoAlpha: 0, duration: 0.24 }, SCENE_TIMING.vms - 0.12);
  timeline.to("[data-scene='vms']", { autoAlpha: 1, duration: 0.3 }, SCENE_TIMING.vms);
  fleet.forEach((rack, index) => {
    timeline.to(rack.vmMesh.scale, { x: 1, y: 1, z: 1, duration: 0.56, ease: "power2.out" }, SCENE_TIMING.vms + 0.08 + index * (isMobile ? 0.045 : 0.03));
  });
  const totalVms = fleet.length * LANDING_CONFIG.vmsPerRack;
  timeline.to(capacityState, { vms: totalVms, duration: 1.15, ease: "power1.inOut", onUpdate: updateCounters }, SCENE_TIMING.vms + 0.08);

  timeline.to("[data-scene='vms']", { autoAlpha: 0, duration: 0.24 }, SCENE_TIMING.regions - 0.12);
  timeline.to("[data-scene='regions']", { autoAlpha: 1, duration: 0.3 }, SCENE_TIMING.regions);
  timeline.to(viewTarget, {
    zoom: zoneScale,
    x: isMobile ? -0.35 : 1.4,
    z: isMobile ? 0 : -1.4,
    y: isMobile ? 4.9 : 1.55,
    duration: 0.9,
    onUpdate: updateCamera
  }, SCENE_TIMING.regions);
  timeline.to(grid.material, { opacity: 0.5, duration: 0.6 }, SCENE_TIMING.regions + 0.08);
  fleet.forEach((rack) => {
    const position = positionForZone(rack, isMobile);
    timeline.to(rack.group.position, { ...position, duration: 1.1, ease: "power2.inOut" }, SCENE_TIMING.regions + 0.1);
  });
  timeline.to([...zoneMarkerElements.values()], { autoAlpha: 1, duration: 0.3, stagger: 0.08 }, SCENE_TIMING.regions + 0.38);

  timeline.to("[data-scene='regions']", { autoAlpha: 0, duration: 0.24 }, SCENE_TIMING.final - 0.12);
  timeline.to("[data-scene='final']", { autoAlpha: 1, duration: 0.35 }, SCENE_TIMING.final);
  timeline.to(viewTarget, { zoom: finalScale, duration: 0.85, onUpdate: updateCamera }, SCENE_TIMING.final);
  timeline.to({}, { duration: SCENE_TIMING.end - SCENE_TIMING.final }, SCENE_TIMING.final);
  return timeline;
}

function resetStoryState(isMobile) {
  framing.intro = framing.closeup = 1;
  Object.assign(viewTarget, isMobile
    ? { x: 0, y: 4.9, z: 0, zoom: 0.68 }
    : { x: 0, y: 1.65, z: 0, zoom: Math.min(1.78, 1.55 * (storyPin.clientWidth / Math.max(1, storyPin.clientHeight))) });
  updateCamera();
  scene.userData.floorGrid.material.opacity = 0;
  racks.forEach((rack, index) => {
    rack.group.position.set(2.2, 0, 0);
    rack.group.scale.setScalar(index === 0 ? 1 : 0.001);
    rack.parts.forEach((part) => part.group.position.set(part.home.x, part.home.y, part.home.z));
    rack.vmMesh.scale.setScalar(0.001);
  });
  capacityState.racks = 1;
  capacityState.storage = LANDING_CONFIG.storagePerRackTb;
  capacityState.vms = 0;
  drawState.progress = reduceMotion.matches ? 1 : 0;
  setLineProgress(drawState.progress);
  zoneMarkerElements.forEach((element) => element.classList.remove("is-visible"));
  gsap.set(zoneMarkerElements.values ? [...zoneMarkerElements.values()] : [], { autoAlpha: 0 });
  setCopyScene("intro");
  updateCounters();
  progressFill.style.transform = "scaleX(0)";
  document.querySelector("#scroll-cue").classList.remove("is-hidden");
}

function renderFrame() {
  if (!renderer || !rafVisible) return;
  // Skip the miniature, unrevealed copies during the close-ups.
  for (const rack of racks) {
    rack.group.visible = rack.group.scale.x > 0.001;
    rack.vmMesh.visible = rack.vmMesh.scale.x > 0.001;
  }
  racks[0].updateCables();
  renderer.render(scene, camera);
  updateZoneMarkers();
}

function failToStatic() {
  document.body.classList.add("static-story");
  setCopyScene("intro");
  loader.classList.add("is-ready");
}

function showCapacity() {
  if (!master) {
    const specs = document.querySelector(".spec-table");
    specs.tabIndex = -1;
    specs.focus({ preventScroll: true });
    specs.scrollIntoView({ block: "center" });
    return;
  }
  const { start, end } = master.scrollTrigger;
  const settled = SCENE_TIMING.scale - 0.16;
  const y = start + (end - start) * settled / master.duration();
  const focusHeading = () => document.querySelector(".story-copy-capacity h2").focus({ preventScroll: true });
  if (lenis) lenis.scrollTo(y, { onComplete: focusHeading });
  else {
    window.scrollTo(0, y);
    ScrollTrigger.update();
    focusHeading();
  }
}

function bindCanopy() {
  const corner = document.querySelector(".canopy");
  corner.innerHTML = canopy;
  const branches = [...corner.querySelectorAll(".branch")].map((stem, i) => ({
    stem, leaves: [...stem.querySelectorAll("use")], stiffness: 62 + i * 19,
    angle: 0, speed: 0
  }));
  let previous = window.scrollY;
  let moving = false;

  // The branch bends with scroll velocity. The lighter tips lag the stem,
  // then settle with it, even when the wheel changes direction mid-swing.
  function sway(time, elapsed) {
    const dt = Math.min(0.05, Math.max(0.001, elapsed / 1000));
    const wind = gsap.utils.clamp(-1, 1, (window.scrollY - previous) / (1100 * dt));
    previous = window.scrollY;
    moving = false;
    branches.forEach((branch, i) => {
      const { stem, leaves, stiffness } = branch;
      const bend = -wind * (2.5 + i) * (1 + 0.22 * Math.sin(time * 5 + i));
      branch.speed += ((bend - branch.angle) * stiffness - 10 * branch.speed) * dt;
      branch.angle += branch.speed * dt;
      if (Math.abs(branch.angle) + Math.abs(branch.speed) > 0.015 && !reduceMotion.matches) {
        moving = true;
      } else {
        branch.angle = branch.speed = 0;
      }
      stem.setAttribute("transform", `rotate(${branch.angle} 0 ${stem.dataset.pivot})`);
      leaves.forEach((leaf, j) => {
        const flutter = branch.angle * (1.15 + 0.6 * Math.sin(time * 7 + j)) - branch.speed * 0.07;
        leaf.setAttribute("transform", `rotate(${flutter}) scale(${1 - Math.abs(flutter) * 0.012} 1)`);
      });
    });
    if (!moving) gsap.ticker.remove(sway);
  }
  window.addEventListener("scroll", () => {
    if (moving || reduceMotion.matches) return;
    moving = true;
    gsap.ticker.add(sway);
  }, { passive: true });
}

function bindLandingActions() {
  const menu = document.querySelector(".platform-menu");
  const nav = document.querySelector(".landing-nav");
  const toggle = document.querySelector(".nav-toggle");
  function setNav(open) {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) menu.open = false;
  }
  toggle.addEventListener("click", () => setNav(!nav.classList.contains("is-open")));
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-toggle, .platform-menu summary")) setNav(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (menu.open) menu.querySelector("summary").focus();
    else if (nav.classList.contains("is-open")) toggle.focus();
    setNav(false);
  });
  document.querySelectorAll("[data-capacity]").forEach(button => button.addEventListener("click", showCapacity));
  try {
    const account = localStorage.getItem("cloudcoredb.user") || sessionStorage.getItem("cloudcoredb.user");
    if (account && JSON.parse(account).access_token) document.querySelector(".button-deploy").href = "./dashboard.html#vms";
  } catch { /* Private browsing can disable storage. Keep the sign-up link. */ }

  const plaqueButton = document.querySelector("#copy-demo-link");
  const plaqueAddress = document.querySelector("#plaque-demo-address");
  const plaqueStatus = document.querySelector("#plaque-copy-status");
  const shareUrl = new URL("./dashboard.html", window.location.href).href;
  plaqueAddress.textContent = shareUrl;

  plaqueButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      plaqueButton.classList.add("is-copied");
      plaqueStatus.textContent = "CloudCoreDB demo link copied.";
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

function configureScrollExperience(isMobile) {
  master?.scrollTrigger?.kill();
  master?.kill();
  if (lenisTicker) gsap.ticker.remove(lenisTicker);
  lenis?.destroy();
  lenis = null;
  lenisTicker = null;

  resetStoryState(isMobile);
  master = makeTimeline(isMobile);

  if (!reduceMotion.matches) {
    lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      syncTouch: false,
      wheelMultiplier: 0.92,
      touchMultiplier: 1.15,
      anchors: true
    });
    lenis.on("scroll", ScrollTrigger.update);
    lenisTicker = (time) => lenis?.raf(time * 1000);
    gsap.ticker.add(lenisTicker);
    gsap.ticker.lagSmoothing(0);
  }

  ScrollTrigger.refresh();
}

function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(storyPin.clientWidth, storyPin.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    initScene();
  } catch (error) {
    console.warn("CloudCoreDB scene could not start WebGL.", error);
    failToStatic();
    return;
  }

  document.body.classList.add("webgl-ready");
  gsap.to(drawState, {
    entrance: 1, duration: reduceMotion.matches ? 0 : 0.95, ease: "power2.out",
    onUpdate: () => setLineProgress(drawState.progress)
  });
  resizeScene();
  storyObserver = new IntersectionObserver(([entry]) => { rafVisible = entry.isIntersecting; }, { threshold: 0 });
  storyObserver.observe(document.querySelector(".scroll-story"));
  resizeObserver = new ResizeObserver(() => resizeScene());
  resizeObserver.observe(storyPin);
  window.addEventListener("resize", resizeScene, { passive: true });
  canvas.addEventListener("pointermove", handlePointerMove, { passive: true });
  canvas.addEventListener("pointerleave", handlePointerLeave, { passive: true });
  gsap.ticker.add(renderFrame);
  configureScrollExperience(mobileQuery.matches);

  renderFrame();
  requestAnimationFrame(() => loader.classList.add("is-ready"));
}

mobileQuery.addEventListener("change", ({ matches }) => {
  if (!master) return;
  const progress = storyProgress;
  // Wait for the previous pin to finish refreshing before setting the new one.
  requestAnimationFrame(() => {
    prepareRacks(matches);
    configureScrollExperience(matches);
    if (progress > 0 && progress < 1) {
      const { start, end } = master.scrollTrigger;
      window.scrollTo(0, start + progress * (end - start));
      ScrollTrigger.update();
    }
  });
});

reduceMotion.addEventListener("change", () => {
  if (master) configureScrollExperience(mobileQuery.matches);
});

window.addEventListener("pagehide", (event) => {
  if (event.persisted) return;
  storyObserver?.disconnect();
  resizeObserver?.disconnect();
  lenis?.destroy();
  gsap.ticker.remove(lenisTicker);
  gsap.ticker.remove(renderFrame);
  renderer?.dispose();
});

bindCanopy();
bindLandingActions();
boot();
