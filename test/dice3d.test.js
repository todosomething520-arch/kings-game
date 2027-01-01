import test from "node:test";
import assert from "node:assert/strict";
import "../public/js/dice3d.js";
const D = globalThis.Dice3D;

function rotX(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }
function rotY(v, a) { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }
const NORMAL = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, -1, 0], 4: [0, 1, 0] };

test("each numeric face lands facing the viewer", () => {
  for (let face = 1; face <= 6; face++) {
    const a = D.faceAngles(face);
    // CSS rotateX then rotateY, applied to the face normal (screen y points down).
    const n = rotY(rotX(NORMAL[face], a.x * Math.PI / 180), a.y * Math.PI / 180);
    assert.ok(n[2] > 0.75, "face " + face + " z " + n[2]);
    assert.equal(D.faceTransform(face), "rotateX(" + a.x + "deg) rotateY(" + a.y + "deg)");
  }
  assert.equal(D.clampFace(9), 1);
});

test("text dice put the result on the front face and fill the other faces", () => {
  const faces = D.textFaces("揉", ["揉", "捏", "拍打", "親"]);
  assert.equal(faces.length, 6);
  assert.equal(faces[0], "揉");
  assert.ok(faces.slice(1).every((f) => f && f !== "揉"));
  const html = D.dieHtml({ kind: "text", text: "30秒", options: ["10下", "15秒"] });
  assert.match(html, /d3-f1"><span class="d3-text[^"]*" style="--tf:[^"]+"><span class="d3-line">30秒<\/span>/);
  assert.match(html, /--ex:-22deg;--ey:-32deg/);
});

test("bald dice land numbered face up only when the die scored", () => {
  const scored = D.dieHtml({ kind: "bald", value: 4, pipFace: 4 });
  assert.match(scored, /data-face="1"/);
  assert.match(scored, /on red/);
  const blank = D.dieHtml({ kind: "bald", value: 0, pipFace: 4 });
  assert.match(blank, /data-face="6"/);
  const rolling = D.dieHtml({ kind: "pips", face: 3, rolling: true, delay: 40 });
  assert.match(rolling, /is-rolling/);
  assert.match(rolling, /--dl:40ms/);
});

test("long dice labels shrink and wrap onto at most three lines", () => {
  const short = D.fitLabel("揉");
  const label = "兩位（小秘書、呀呀）";
  const long = D.fitLabel(label);
  assert.ok(long.size < short.size);
  assert.ok(long.lines.length > 1 && long.lines.length <= 3);
  assert.equal(long.lines.join(""), label);
  const escaped = D.dieHtml({ kind: "text", text: "<b>測試</b>" });
  assert.ok(!escaped.includes("<b>"));
  assert.ok(escaped.includes("&lt;b&gt;"));
});
