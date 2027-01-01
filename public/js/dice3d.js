(function (root) {
  "use strict";
  // Shared realistic 3D dice: CSS cubes animated with transform/opacity only.
  var TILT_X = -22;
  var TILT_Y = -32;
  // Rotation (deg) that brings each face to the front, before the viewing tilt.
  var FACE_TURN = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var ROLL_MS = 1000;
  var REDUCED_MS = 180;

  function clampFace(face) {
    var n = Math.round(Number(face) || 1);
    return n >= 1 && n <= 6 ? n : 1;
  }

  function faceAngles(face) {
    var t = FACE_TURN[clampFace(face)];
    return { x: TILT_X + t[0], y: TILT_Y + t[1] };
  }

  function faceTransform(face) {
    var a = faceAngles(face);
    return "rotateX(" + a.x + "deg) rotateY(" + a.y + "deg)";
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function pipHtml(n, redStyle) {
    var on = PIPS[n] || PIPS[1];
    var red = redStyle && (n === 1 || n === 4);
    var html = "";
    for (var i = 0; i < 9; i++) html += '<i class="' + (on.indexOf(i) >= 0 ? "on" : "") + (red ? " red" : "") + '"></i>';
    return '<span class="d3-pips">' + html + "</span>";
  }

  // Six text faces: index 0 is the front face (lands on the result).
  function textFaces(result, options) {
    var faces = [String(result == null ? "" : result)];
    var pool = (Array.isArray(options) ? options : []).map(function (o) { return String(o == null ? "" : o); }).filter(Boolean);
    var others = pool.filter(function (o) { return o !== faces[0]; });
    var source = others.length ? others : pool;
    for (var i = 0; faces.length < 6; i++) faces.push(source.length ? source[i % source.length] : faces[0]);
    return faces;
  }

  function textClass(text) {
    var len = [...String(text || "")].length;
    return len <= 2 ? "len-s" : len <= 4 ? "len-m" : len <= 8 ? "len-l" : "len-xl";
  }


  function charWidth(ch) {
    if (ch === " " || ch === "\t") return .35;
    if (/[ilI1.,:;'!|\-]/.test(ch)) return .4;
    if (/[MW@#%&]/.test(ch)) return 1;
    var c = ch.codePointAt(0);
    if (c < 128) return /[A-Z0-9]/.test(ch) ? .78 : .64;
    if (c >= 0x1f000) return 1.35;
    if (c === 0xfe0f || c === 0x200d) return 0;
    return 1.05;
  }
  function textWidth(chars) {
    var w = 0;
    for (var i = 0; i < chars.length; i++) w += charWidth(chars[i]);
    return w;
  }
  function fitLabel(value) {
    var text = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
    var chars = typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), function (x) { return x.segment; })
      : Array.from(text);
    var best = { lines: [text], size: .3 };
    var bestScore = -1;
    var maxLines = Math.min(3, Math.max(1, chars.length));
    function consider(cuts) {
      var lines = [], start = 0, widest = 0, penalty = 0;
      var ends = cuts.concat([chars.length]);
      for (var i = 0; i < ends.length; i++) {
        var part = chars.slice(start, ends[i]);
        var line = part.join("").trim();
        lines.push(line);
        widest = Math.max(widest, textWidth(Array.from(line)));
        if (i < cuts.length) {
          var prev = chars[ends[i] - 1], next = chars[ends[i]];
          if (/[、，,。！？!?\s）)]/.test(prev)) penalty -= 1.6;
          else if (/[（(]/.test(next)) penalty -= 1.4;
          else if (/[）)、，,。！？!?]/.test(next) || /[（(]/.test(prev)) penalty += 1;
          else if (/[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next)) penalty += .3;
        }
        start = ends[i];
      }
      var cap = chars.length <= 2 ? .3 : chars.length <= 4 ? .22 : .22;
      var size = Math.min(cap, .82 / Math.max(widest, .1), .78 / (lines.length * 1.12));
      var balance = 0;
      if (lines.length > 1) {
        for (var n = 0; n < lines.length; n++) {
          var lw = textWidth(Array.from(lines[n]));
          balance += Math.max(0, widest * .55 - lw) / Math.max(widest, .1);
        }
      }
      var score = size * 10 - penalty * .1 - (lines.length - 1) * .22 - balance * .8;
      if (score > bestScore) { bestScore = score; best = { lines: lines, size: size }; }
    }
    consider([]);
    if (maxLines >= 2) {
      for (var i = 1; i < chars.length; i++) {
        consider([i]);
        if (maxLines >= 3) {
          // Very long custom labels use even partitions to keep rendering inexpensive.
          if (chars.length <= 40) {
            for (var j = i + 1; j < chars.length; j++) consider([i, j]);
          }
        }
      }
      if (chars.length > 40) consider([Math.ceil(chars.length / 3), Math.ceil(chars.length * 2 / 3)]);
    }
    return best;
  }

  function rand(min, max) { return min + Math.random() * (max - min); }
  function sign() { return Math.random() < 0.5 ? -1 : 1; }

  // opts: { kind: "pips"|"text"|"bald", face, value, text, options, red, rolling, delay, scatter, label }
  function dieHtml(opts) {
    opts = opts || {};
    var kind = opts.kind || "pips";
    var faces = "";
    var landFace;
    if (kind === "text") {
      var list = textFaces(opts.text, opts.options);
      landFace = 1;
      var cache = Object.create(null);
      for (var i = 0; i < 6; i++) {
        var fitted = cache[list[i]] || (cache[list[i]] = fitLabel(list[i]));
        var labelHtml = fitted.lines.map(function (line) { return '<span class="d3-line">' + esc(line) + "</span>"; }).join("");
        faces += '<span class="d3-face d3-f' + (i + 1) + '"><span class="d3-text ' + textClass(list[i]) + '" style="--tf:' + fitted.size.toFixed(4) + '">' + labelHtml + "</span></span>";
      }
    } else if (kind === "bald") {
      var value = Number(opts.value) || 0;
      landFace = value ? 1 : 6;
      for (var b = 1; b <= 6; b++) {
        faces += '<span class="d3-face d3-f' + b + (b === 1 ? "" : " is-blank") + '">' + (b === 1 ? pipHtml(clampFace(opts.pipFace || value || 1), true) : '<span class="d3-shine"></span>') + "</span>";
      }
    } else {
      landFace = clampFace(opts.face);
      for (var p = 1; p <= 6; p++) {
        faces += '<span class="d3-face d3-f' + p + '">' + pipHtml(p, opts.red !== false) + "</span>";
      }
    }
    var end = faceAngles(landFace);
    var style = "--ex:" + end.x + "deg;--ey:" + end.y + "deg;";
    var rolling = Boolean(opts.rolling);
    if (rolling) {
      var turnsX = sign() * (2 + Math.floor(Math.random() * 2)) * 360;
      var turnsY = sign() * (2 + Math.floor(Math.random() * 2)) * 360;
      style += "--sx:" + (end.x + turnsX + Math.round(rand(-40, 40))) + "deg;--sy:" + (end.y + turnsY + Math.round(rand(-40, 40))) + "deg;--sz:" + Math.round(sign() * rand(120, 300)) + "deg;";
      style += "--dx:calc(var(--s) * " + (rand(-1, 1) * .1).toFixed(3) + "));--h:" + Math.round(rand(34, 46)) + "px;";
      style += "--dl:" + Math.round(opts.delay || 0) + "ms;";
    }
    return '<span class="d3-die d3-' + kind + (rolling ? " is-rolling" : "") + '" style="' + style + '" data-face="' + landFace + '"' + (opts.label ? ' aria-label="' + esc(opts.label) + '"' : ' aria-hidden="true"') + '>'
      + '<span class="d3-shadow"></span>'
      + '<span class="d3-lift"><span class="d3-squash"><span class="d3-cube" style="transform:' + faceTransform(landFace) + '">' + faces + "</span></span></span>"
      + "</span>";
  }

  function reducedMotion() {
    try { return Boolean(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; }
  }

  function rollDuration(maxDelay) {
    if (reducedMotion()) return REDUCED_MS + 40;
    return ROLL_MS + (maxDelay || 0) + 60;
  }

  // Small tick on each bounce. sound: { on: fn -> bool, blip: fn(freq, dur) }
  function bounceTicks(sound, delay, count) {
    if (!sound || typeof sound.blip !== "function") return;
    if (typeof sound.on === "function" && !sound.on()) return;
    if (reducedMotion()) return;
    var at = [330, 640, 850];
    for (var i = 0; i < Math.min(count || 3, at.length); i++) {
      (function (ms, k) {
        setTimeout(function () { try { sound.blip(520 - k * 90, 0.035); } catch (e) {} }, (delay || 0) + ms);
      })(at[i], i);
    }
  }

  var api = { ROLL_MS: ROLL_MS, REDUCED_MS: REDUCED_MS, FACE_TURN: FACE_TURN, clampFace: clampFace, faceAngles: faceAngles, faceTransform: faceTransform, textFaces: textFaces, fitLabel: fitLabel, dieHtml: dieHtml, reducedMotion: reducedMotion, rollDuration: rollDuration, bounceTicks: bounceTicks };
  root.Dice3D = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
