// Panel artwork is measured in the same coordinates as the 3D sleds and jacks.
// Draw it once, then reuse the textures at every zoom level.
export const frame = { w: 712, h: 1500, d: 600, rail: 51, lip: 38 };
export const devices = [
  { name: "cooling", top: 54, bottom: 208 },
  { name: "storage", top: 208, bottom: 611 },
  { name: "router", top: 611, bottom: 678 },
  { name: "switch", top: 678, bottom: 745 },
  { name: "firewall", top: 745, bottom: 806 },
  { name: "cpu", top: 806, bottom: 907 },
  { name: "gpu", top: 907, bottom: 1008 },
  { name: "power", top: 1008, bottom: 1446 }
];

// Port coordinates relative to the face, before projecting into world space.
export const looms = [
  { from: "router", to: "switch", x: 382, endX: 228, count: 4, step: 29, y: 646, endY: 714, slack: 48 },
  { from: "switch", to: "cpu", x: 69, endX: 126, count: 3, step: 26, y: 714, endY: 870, slack: 66 },
  { from: "switch", to: "gpu", x: 498, endX: 420, count: 3, step: 26, y: 714, endY: 970, slack: 83 }
];

const ink = "#1c1918";
const steel = ["#746f69", "#b9b4ad", "#928e88", "#a49f97", "#77716b"];
const graphite = ["#403e3b", "#625e58", "#484440", "#35312e"];
const ivory = ["#fff3db", "#f9e1c6", "#ffeace", "#f2d7b8"];

function panel(w, h, draw, scale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineWidth = 2;
  draw(ctx, w, h);
  return canvas;
}

function sheen(ctx, colors, x, w) {
  const gradient = ctx.createLinearGradient(x, 0, x + w, 0);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function plate(ctx, x, y, w, h, paint, radius = 3) {
  ctx.fillStyle = Array.isArray(paint) ? sheen(ctx, paint, x, w) : paint;
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff8eb88";
  ctx.fillRect(x + 2, y + 1, w - 4, 2);
  ctx.fillStyle = "#19151266";
  ctx.fillRect(x + 2, y + h - 4, w - 4, 3);
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function led(ctx, x, y, r = 3.6, on = true) {
  ctx.save();
  if (on) {
    ctx.shadowBlur = r * 3;
    ctx.shadowColor = "#d5ff60";
  }
  circle(ctx, x, y, r, on ? "#e3ff83" : "#585841");
  circle(ctx, x - 1, y - 1, r * .46, on ? "#fcffcd" : "#948f64");
  ctx.restore();
}

function grille(ctx, x, y, w, h, step = 10) {
  ctx.beginPath();
  for (let row = 0; row * step < h; row++) {
    for (let i = row % 2 * .5; i * step < w; i++) {
      const cx = x + i * step;
      const cy = y + row * step;
      ctx.moveTo(cx + step * .414, cy);
      ctx.arc(cx, cy, step * .414, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = "#1a1918";
  ctx.shadowColor = "#fff9ef99";
  ctx.shadowOffsetY = 1.8;
  ctx.fill();
  ctx.shadowOffsetY = 0;
  ctx.shadowColor = "transparent";
}

function badge(ctx, x, cy, text, width) {
  plate(ctx, x, cy - 16, width, 32, graphite);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff9ed";
  ctx.font = "bold 22px Arial, sans-serif";
  ctx.fillText(text, x + width / 2, cy + 1, width - 11);
}

function socket(ctx, x, y) {
  plate(ctx, x - 13, y - 15, 26, 30, "#e4dfd4", 1);
  ctx.fillStyle = "#171514";
  ctx.fillRect(x - 10, y - 9, 20, 20);
  ctx.fillRect(x - 6, y - 12, 12, 6);
  ctx.fillStyle = "#cdb289";
  for (let j = -3; j <= 3; j++) ctx.fillRect(x + j * 2, y + 7, 1, 4);
}

function cooling(ctx) {
  for (let i = 0; i < 3; i++) {
    const y = 2 + i * 51;
    plate(ctx, 28, y, 554, 44, steel);
    for (let j = 0; j < 49; j++) {
      const x = 37 + j * 11;
      ctx.fillStyle = "#131212";
      ctx.fillRect(x, y + 13, 9, 7);
      ctx.fillRect(x, y + 22, 9, 7);
      ctx.fillStyle = "#ada9a1";
      ctx.fillRect(x, y + 45, 2, 6);
    }
  }
}

function storage(ctx) {
  for (let row = 0; row < 3; row++) {
    const y = 2 + row * 134;
    plate(ctx, 28, y, 554, 130, steel);
    plate(ctx, 35, y + 9, 540, 110, "#100f0e");
    for (let i = 0; i < 20; i++) {
      const x = 40 + i * 26.65;
      plate(ctx, x, y + 12, 20, 104, ["#6b6862", "#aaa69d", "#87847e", "#514f49"]);
      plate(ctx, x + 2, y + 14, 16, 26, "#77756c");
      led(ctx, x + 10, y + 26, 2.7, false);
      led(ctx, x + 10, y + 80, 4.4, (i + 3 * row) % 9 !== 0);
      ctx.fillStyle = ink;
      ctx.fillRect(x + 4, y + 87, 12, 4);
    }
  }
}

function network(ctx, name) {
  if (name === "router") {
    badge(ctx, 39, 34, "ROUTER", 102);
    grille(ctx, 158, 22, 147, 26, 9);
    for (let i = 0; i < 4; i++) socket(ctx, 382 + i * 29, 35);
    for (let i = 0; i < 4; i++) {
      led(ctx, 511 + i * 17, 25, 3.6, i !== 1);
      led(ctx, 511 + i * 17, 42, 3.6, i % 2 === 0);
    }
  } else if (name === "switch") {
    for (let i = 0; i < 7; i++) socket(ctx, 43 + i * 26, 36);
    for (let i = 0; i < 4; i++) socket(ctx, 228 + i * 29, 36);
    badge(ctx, 350, 34, "SWITCH", 97);
    led(ctx, 467, 33);
    for (let i = 0; i < 3; i++) socket(ctx, 498 + i * 26, 36);
  } else {
    badge(ctx, 187, 31, "FIREWALL", 128);
    grille(ctx, 338, 22, 112, 20, 9);
    led(ctx, 476, 31);
    led(ctx, 498, 31);
  }
}

function compute(ctx, name, h) {
  plate(ctx, 36, 11, 68, h - 22, "#6d6961");
  badge(ctx, 41, h / 2, name.toUpperCase(), 58);
  led(ctx, 47, 20);
  led(ctx, 47, h - 20);
  const cpu = name === "cpu";
  const x = cpu ? 126 : 420;
  grille(ctx, 119, 19, 412, 24, 12);
  if (cpu) grille(ctx, 215, 43, 316, 38, 12);
  else {
    grille(ctx, 119, 43, 274, 38, 12);
    grille(ctx, 499, 43, 32, 38, 12);
  }
  for (let i = 0; i < 3; i++) socket(ctx, x + i * 26, cpu ? 64 : 63);
  plate(ctx, 546, 14, 24, h - 28, graphite);
  for (let i = 0; i < 4; i++) led(ctx, 558, 26 + i * 16, 3.4, i !== 2);
}

function power(ctx) {
  for (let i = 0; i < 4; i++) {
    const y = 1 + i * 52;
    plate(ctx, 28, y, 554, 50, steel);
    grille(ctx, 59, y + 17, 328, 19, 8);
    for (let j = 0; j < 6; j++) led(ctx, 445 + 20 * j, y + 25, 3.7, (i + j) % 3 === 0);
  }
  for (let i = 0; i < 5; i++) {
    const x = 28 + i * 111;
    plate(ctx, x, 210, 110, 111, steel);
    plate(ctx, x + 5, 229, 77, 71, graphite);
    ctx.fillStyle = ink;
    for (let j = 0; j < 7; j++) ctx.fillRect(x + 11 + j * 10, 234, 5, 59);
    plate(ctx, x + 73, 238, 20, 52, ["#96a855", "#e4ef9f", "#839151"]);
    led(ctx, x + 94, 221);
  }
  plate(ctx, 28, 324, 554, 112, graphite);
  grille(ctx, 50, 341, 390, 80, 12);
  for (const y of [355, 403]) {
    for (let i = 0; i < 3; i++) led(ctx, 451 + i * 14, y, 3.5, i !== 1);
    plate(ctx, 498, y - 18, 66, 36, "#262421");
    ctx.fillStyle = "#c4bdb0";
    for (let i = 0; i < 3; i++) ctx.fillRect(511 + i * 16, y - (i === 1 ? 10 : 3), 4, 11);
  }
}

function deviceFace({ name, top, bottom }) {
  return panel(frame.w - 2 * frame.rail, bottom - top, (ctx, w, h) => {
    ctx.fillStyle = "#171514";
    ctx.fillRect(0, 0, w, h);
    if (name === "cooling") cooling(ctx);
    else if (name === "storage") storage(ctx);
    else if (name === "power") power(ctx);
    else {
      plate(ctx, 28, 1, 554, h - 2, name === "firewall" ? graphite : steel);
      if (name === "cpu" || name === "gpu") compute(ctx, name, h);
      else network(ctx, name);
    }
    for (const x of [14, w - 14]) {
      plate(ctx, x - 13, 1, 26, h - 2, graphite);
      const pairs = Math.max(1, Math.round(h / 133));
      for (let i = 0; i < pairs; i++) {
        for (const y of [16, h / pairs - 16]) {
          const cy = y + i * h / pairs;
          circle(ctx, x, cy, 7.5, "#111");
          circle(ctx, x, cy, 5, "#615e56");
          circle(ctx, x - 2, cy - 2, 2, "#d2cbc1");
          circle(ctx, x, cy, 2, ink);
        }
      }
    }
  }, 2);
}

function fan(ctx, x, y) {
  circle(ctx, x, y, 127, ink);
  circle(ctx, x, y, 122, "#a08e77");
  circle(ctx, x, y, 116, "#292624");
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 9; i++) {
    ctx.rotate(2 * Math.PI / 9);
    ctx.beginPath();
    ctx.moveTo(-6, -21);
    ctx.quadraticCurveTo(24, -65, 0, -108);
    ctx.quadraticCurveTo(46, -105, 61, -76);
    ctx.quadraticCurveTo(38, -45, 19, -9);
    ctx.fillStyle = "#615951";
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "#b3a99b";
  ctx.lineWidth = 4;
  for (let r = 32; r < 115; r += 16) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  circle(ctx, x, y, 28, ink);
  circle(ctx, x, y, 21, "#8d847c");
  circle(ctx, x, y, 9, ink);
}

// Distant racks and the WebGL fallback share this assembled face.
function assembledFace(faces, palette) {
  return panel(frame.w, frame.h, (ctx, w, h) => {
    plate(ctx, 0, 0, w, h, ivory);
    plate(ctx, 38, 37, w - 76, h - 74, ink);
    devices.forEach(({ top, bottom }, i) => ctx.drawImage(faces[i], frame.rail, top, w - 2 * frame.rail, bottom - top));
    for (const { x, y, endX, endY, count, step } of looms) {
      for (let j = 0; j < count; j++) {
        const dx = frame.rail + j * step;
        ctx.beginPath();
        ctx.moveTo(dx + x, y);
        ctx.bezierCurveTo(dx + x, (y + endY) / 2, dx + endX, (y + endY) / 2, dx + endX, endY);
        ctx.strokeStyle = palette.burgundy;
        ctx.lineWidth = 12;
        ctx.stroke();
      }
    }
  });
}

export function rackPanels(palette) {
  const faces = devices.map(deviceFace);
  const front = assembledFace(faces, palette);
  const side = panel(frame.d, frame.h, (ctx, w, h) => {
    plate(ctx, 0, 0, w, h, ["#f8dfc3", "#edcba7", "#dbb792"]);
    ctx.fillStyle = "#ffefd7";
    ctx.fillRect(4, 0, 8, h);
  });
  const roof = panel(frame.w, frame.d, (ctx, w, h) => {
    plate(ctx, 1, 1, w - 2, h - 2, ivory);
    plate(ctx, 25, 25, w - 50, h - 50, "#ead0b4");
    for (const x of [200, 512]) {
      fan(ctx, x, 273);
      grille(ctx, x - 107, 465, 215, 48, 11);
    }
  });
  const lid = panel(610, 575, (ctx, w, h) => {
    plate(ctx, 0, 0, w, h, steel);
    plate(ctx, 20, 22, w - 40, h - 44, ["#8b867e", "#bcb8af", "#a19c94"]);
    for (const x of [46, w - 46]) for (const y of [45, h - 45]) circle(ctx, x, y, 6, ink);
    grille(ctx, 79, 408, 449, 89, 11);
  });
  const shadow = panel(256, 256, ctx => {
    ctx.shadowColor = "#48251d66";
    ctx.shadowOffsetX = 270;
    for (const blur of [34, 9]) {
      ctx.shadowBlur = blur;
      ctx.fillRect(-194, 72, 112, 113);
    }
  });
  return { front, side, roof, lid, faces, shadow };
}

// Keep the same hardware and direct account links on devices without WebGL.
export function staticRack(palette) {
  const front = assembledFace(devices.map(deviceFace), palette);
  return panel(898, 1570, ctx => {
    ctx.save();
    ctx.transform(1, -.05, 0, 1, 1, 38);
    ctx.drawImage(front, 0, 0);
    ctx.restore();
    const seam = frame.w + 1;
    const top = 38 - frame.w * .05;
    ctx.fillStyle = sheen(ctx, ["#f8dfc3", "#edcba7", "#dbb792"], seam, 182);
    ctx.strokeStyle = ink;
    ctx.beginPath();
    ctx.moveTo(seam, top);
    ctx.lineTo(seam + 182, top + 98);
    ctx.lineTo(seam + 182, top + frame.h - 76);
    ctx.lineTo(seam, top + frame.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
}
