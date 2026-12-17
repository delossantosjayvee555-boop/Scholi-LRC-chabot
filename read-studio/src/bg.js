(function () {
  'use strict';

  /* ------------------------------------------------------------------ helpers */
  var $ = function (s) { return document.querySelector(s); };
  var canvas = $('#gl'), noteEl = $('#note');
  var reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var HAS_THREE = typeof window.THREE !== 'undefined';
  var T = window.THREE;

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function say(msg) { noteEl.textContent = msg || ''; }

  /* ------------------------------------------------------------ film grain tile */
  (function grain() {
    try {
      var c = document.createElement('canvas'); c.width = c.height = 160;
      var g = c.getContext('2d'), img = g.createImageData(160, 160), r = rng(5);
      for (var i = 0; i < img.data.length; i += 4) {
        var v = 120 + r() * 135;
        img.data[i] = v; img.data[i + 1] = v * 0.94; img.data[i + 2] = v * 0.82; img.data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      $('#grain').style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
    } catch (e) { /* grain is optional */ }
  })();

  /* ------------------------------------------------------- 1. graphic background */
  var gfxPortrait = null;
  function buildGraphic(portrait) {
    var R = rng(21), W = 1600, H = 1000, s = '', i, j, a;
    var cx = portrait ? 800 : 1150, cy = portrait ? 300 : 345, k = portrait ? 0.78 : 1;
    s += '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';
    s += '<defs>' +
      '<radialGradient id="sky" cx="72%" cy="22%" r="95%"><stop offset="0" stop-color="#1c2f6b"/><stop offset=".42" stop-color="#0c1634"/><stop offset="1" stop-color="#060a16"/></radialGradient>' +
      '<radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f1dca6" stop-opacity=".30"/><stop offset=".5" stop-color="#d6b46a" stop-opacity=".08"/><stop offset="1" stop-color="#d6b46a" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="archfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27428f" stop-opacity=".34"/><stop offset="1" stop-color="#0a1228" stop-opacity=".1"/></linearGradient>' +
      '<linearGradient id="fadeg" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#000"/><stop offset=".72" stop-color="#fff"/></linearGradient>' +
      '<mask id="fade"><rect width="' + W + '" height="' + H + '" fill="url(#fadeg)"/></mask>' +
      '<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6b46a" stop-opacity="0"/><stop offset="1" stop-color="#d6b46a" stop-opacity=".16"/></linearGradient>' +
      '</defs>';
    s += '<rect width="' + W + '" height="' + H + '" fill="url(#sky)"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (560 * k) + '" fill="url(#halo)"/>';

    // stars
    for (i = 0; i < 110; i++) {
      var sx = R() * W, sy = R() * 620, sr = 0.5 + R() * 1.3, so = 0.15 + R() * 0.6;
      s += '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + sr.toFixed(2) + '" fill="' + (R() > .5 ? '#f1dca6' : '#c9d4ff') + '" opacity="' + so.toFixed(2) + '"/>';
    }

    // rose window
    s += '<g class="ln" transform="translate(' + cx + ' ' + cy + ') scale(' + k + ')">';
    var radii = [46, 96, 162, 236, 318], ops = [.5, .38, .32, .26, .34];
    for (i = 0; i < radii.length; i++) s += '<circle r="' + radii[i] + '" stroke-width="1.2" opacity="' + ops[i] + '"/>';
    s += '<circle r="338" stroke-width="2" stroke-dasharray="1 9" stroke-linecap="round" opacity=".5"/>';
    s += '<circle r="352" stroke-width=".8" opacity=".22"/>';
    for (i = 0; i < 48; i++) {
      a = i / 48 * Math.PI * 2;
      s += '<line x1="' + (96 * Math.cos(a)).toFixed(1) + '" y1="' + (96 * Math.sin(a)).toFixed(1) + '" x2="' + (318 * Math.cos(a)).toFixed(1) + '" y2="' + (318 * Math.sin(a)).toFixed(1) + '" stroke-width=".8" opacity="' + (i % 4 === 0 ? .3 : .13) + '"/>';
    }
    for (i = 0; i < 12; i++) {
      a = i / 12 * Math.PI * 2;
      s += '<circle cx="' + (132 * Math.cos(a)).toFixed(1) + '" cy="' + (132 * Math.sin(a)).toFixed(1) + '" r="40" stroke-width="1" opacity=".3"/>';
    }
    for (i = 0; i < 24; i++) {
      a = (i + .5) / 24 * Math.PI * 2;
      s += '<circle cx="' + (277 * Math.cos(a)).toFixed(1) + '" cy="' + (277 * Math.sin(a)).toFixed(1) + '" r="15" stroke-width="1" opacity=".34"/>';
    }
    s += '<path d="M0 -30 L30 0 L0 30 L-30 0Z" stroke-width="1.2" opacity=".6"/></g>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="3" fill="#f1dca6" opacity=".9"/>';

    // arcade of arches with shelved books
    var palette = ['#1b2f6e', '#14265a', '#24407f', '#0f2f48', '#2a2146', '#3a3358', '#d6b46a', '#5c4b2a'];
    s += '<g mask="url(#fade)">';
    for (i = 0; i < 8; i++) {
      var x0 = -30 + i * 236, sh = 700;
      var outer = 'M' + x0 + ' ' + H + 'V' + sh + 'A100 100 0 0 1 ' + (x0 + 200) + ' ' + sh + 'V' + H;
      var inner = 'M' + (x0 + 16) + ' ' + H + 'V' + sh + 'A84 84 0 0 1 ' + (x0 + 184) + ' ' + sh + 'V' + H;
      s += '<path d="' + outer + 'Z" fill="url(#archfill)"/>';
      for (j = 0; j < 3; j++) {
        var by = 790 + j * 80, bx = x0 + 22;
        while (bx < x0 + 176) {
          var bw = 6 + R() * 8, bh = 34 + R() * 30, ci = Math.floor(R() * palette.length);
          if (R() < .06) { bx += 14; continue; }
          s += '<rect x="' + bx.toFixed(1) + '" y="' + (by - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + palette[ci] + '" opacity="' + (ci >= 6 ? .5 : .55) + '"/>';
          bx += bw + 1;
        }
        s += '<line class="ln" x1="' + (x0 + 16) + '" y1="' + by + '" x2="' + (x0 + 184) + '" y2="' + by + '" stroke-width="1.2" opacity=".45"/>';
      }
      s += '<path class="ln" d="' + outer + '" stroke-width="1.6" opacity=".55"/>';
      s += '<path class="ln" d="' + inner + '" stroke-width=".9" opacity=".32"/>';
      s += '<path class="ln" d="M' + (x0 + 100) + ' ' + (sh - 118) + 'l5 7-5 7-5-7Z" stroke-width="1" opacity=".6"/>';
      // pilaster
      s += '<line class="ln" x1="' + (x0 + 218) + '" y1="' + sh + '" x2="' + (x0 + 218) + '" y2="' + H + '" stroke-width="1" opacity=".3"/>';
      s += '<rect class="ln" x="' + (x0 + 208) + '" y="' + (sh - 4) + '" width="20" height="8" stroke-width="1" opacity=".5"/>';
    }
    s += '</g>';
    s += '<rect y="900" width="' + W + '" height="100" fill="url(#floor)"/>';
    s += '<line class="ln" x1="0" y1="968" x2="' + W + '" y2="968" stroke-width="1" opacity=".35"/>';
    s += '</svg>';
    $('#gfx').innerHTML = s;
  }
  function layoutGraphic() {
    var p = window.innerWidth < window.innerHeight * 0.9;
    if (p !== gfxPortrait) { gfxPortrait = p; buildGraphic(p); }
  }
  layoutGraphic();

  /* ------------------------------------------------------------- 3D foundations */
  var gl = { ok: HAS_THREE, renderer: null, ctx: null, dpr: 1 };

  function makeGlowTexture() {
    var size = 128, c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,255,255,.6)');
    gr.addColorStop(0.55, 'rgba(255,255,255,.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    var t = new T.CanvasTexture(c); t.userData = { shared: true }; return t;
  }

  function makeEnv(renderer) {
    var env = new T.Scene();
    env.add(new T.Mesh(new T.BoxGeometry(40, 40, 40), new T.MeshBasicMaterial({ color: 0x0b1433, side: T.BackSide })));
    function panel(w, h, x, y, z, hex, gain) {
      var col = new T.Color(hex).multiplyScalar(gain);
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    }
    panel(16, 5, 0, 17, 3, 0xffd9a0, 3.2);
    panel(6, 14, -17, 2, 4, 0xffe6b8, 2.2);
    panel(5, 11, 16, 0, -6, 0x5c76e0, 0.9);
    panel(12, 3, 0, -14, 6, 0x9a7d3f, 1.6);
    panel(4, 4, 6, 9, 15, 0xffeccc, 2.4);
    var pm = new T.PMREMGenerator(renderer);
    var tex = pm.fromScene(env, 0.03).texture;
    pm.dispose();
    env.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    tex.userData = { shared: true };
    return tex;
  }

  function makeDust(count, box, colA, colB, size, seed, glow) {
    var r = rng(seed), pos = new Float32Array(count * 3), col = new Float32Array(count * 3), meta = new Float32Array(count * 3);
    var ca = new T.Color(colA), cb = new T.Color(colB), c = new T.Color(), i;
    for (i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * box.x; pos[i * 3 + 1] = (r() - 0.5) * box.y; pos[i * 3 + 2] = (r() - 0.5) * box.z;
      c.copy(ca).lerp(cb, r()); var b = 0.35 + r() * 0.65;
      col[i * 3] = c.r * b; col[i * 3 + 1] = c.g * b; col[i * 3 + 2] = c.b * b;
      meta[i * 3] = 0.4 + r() * 0.8; meta[i * 3 + 1] = r() * 6.28; meta[i * 3 + 2] = 0.05 + r() * 0.2;
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    var mat = new T.PointsMaterial({ size: size, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true });
    var pts = new T.Points(geo, mat);
    pts.frustumCulled = false;
    pts.userData = { meta: meta, box: box };
    return pts;
  }
  function stepDust(pts, t, dt, vx, vy, vz) {
    var p = pts.geometry.attributes.position.array, m = pts.userData.meta, b = pts.userData.box, n = p.length / 3, i, k;
    for (i = 0; i < n; i++) {
      k = i * 3;
      p[k] += (vx * m[k] + Math.sin(t * 0.3 + m[k + 1]) * m[k + 2]) * dt;
      p[k + 1] += vy * m[k] * dt;
      p[k + 2] += vz * m[k] * dt;
      if (p[k] > b.x / 2) p[k] -= b.x; else if (p[k] < -b.x / 2) p[k] += b.x;
      if (p[k + 1] > b.y / 2) p[k + 1] -= b.y; else if (p[k + 1] < -b.y / 2) p[k + 1] += b.y;
      if (p[k + 2] > b.z / 2) p[k + 2] -= b.z; else if (p[k + 2] < -b.z / 2) p[k + 2] += b.z;
    }
    pts.geometry.attributes.position.needsUpdate = true;
  }
  function glowSprite(glow, hex, scale, opacity, fog) {
    var m = new T.SpriteMaterial({ map: glow, color: hex, transparent: true, opacity: opacity, depthWrite: false, blending: T.AdditiveBlending, fog: !!fog });
    var s = new T.Sprite(m); s.scale.set(scale, scale, 1); return s;
  }
  function disposeScene(sc) {
    sc.traverse(function (o) {
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
      var m = o.material;
      if (m) (Array.isArray(m) ? m : [m]).forEach(function (mm) {
        ['map', 'alphaMap', 'emissiveMap'].forEach(function (k) { if (mm[k] && !(mm[k].userData && mm[k].userData.shared)) mm[k].dispose(); });
        mm.dispose();
      });
      if (o.isInstancedMesh) o.dispose();
    });
  }
  function standard(hex, metal, rough, extra) {
    var o = { color: hex, metalness: metal, roughness: rough };
    if (extra) for (var k in extra) o[k] = extra[k];
    return new T.MeshStandardMaterial(o);
  }

  /* ------------------------------------------------------------ 2. Scriptorium */
  function buildScriptorium(ctx) {
    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x070c1c, 0.05);
    scene.environment = ctx.env;
    var camera = new T.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 10);

    scene.add(new T.AmbientLight(0x4a5a90, 0.85));
    var key = new T.DirectionalLight(0xffcf8a, 1.35); key.position.set(6, 8, 8); scene.add(key);
    var rim = new T.DirectionalLight(0x5b78ff, 0.8); rim.position.set(-8, -2, -6); scene.add(rim);
    var warm = new T.PointLight(0xffd08a, 1.4, 26, 1.6); warm.position.set(0, 1, 4); scene.add(warm);

    var back1 = glowSprite(ctx.glow, 0xd6a24c, 40, 0.36, false); back1.position.set(3, 1, -18); scene.add(back1);
    var back2 = glowSprite(ctx.glow, 0x2d49c4, 46, 0.24, false); back2.position.set(-9, -3, -20); scene.add(back2);

    var R = rng(7), root = new T.Group(); scene.add(root);

    // page texture with soft "text lines"
    var pc = document.createElement('canvas'); pc.width = 128; pc.height = 170;
    var pg = pc.getContext('2d'); pg.fillStyle = '#efe5c9'; pg.fillRect(0, 0, 128, 170);
    var pr = rng(3);
    pg.fillStyle = 'rgba(70,56,30,.38)';
    for (var ly = 22; ly < 150; ly += 7) { var lw = 70 + pr() * 28; if (pr() < .12) lw *= .45; pg.fillRect(18, ly, lw, 2); }
    pg.fillStyle = 'rgba(110,84,36,.5)'; pg.fillRect(18, 10, 40, 3);
    var pageTex = new T.CanvasTexture(pc);
    pageTex.anisotropy = 4;

    var gold = standard(0xd6b46a, 1, 0.3);
    var pageEdge = standard(0xd9c9a0, 0, 0.85, { emissive: 0x1a1408, envMapIntensity: 0.3 });
    var pageSheet = standard(0xe6d5aa, 0, 0.9, { map: pageTex, side: T.DoubleSide, emissive: 0x1a1408, envMapIntensity: 0.3 });
    var goldLine = new T.LineBasicMaterial({ color: 0xe9cd8d, transparent: true, opacity: 0.9 });
    var plateMat = new T.MeshBasicMaterial({ color: 0xd6b46a });
    var covers = [0x13265a, 0x0c1a42, 0x1a2d68, 0x0d2b42, 0x2a1a3a, 0x0f2150].map(function (c) { return standard(c, 0.05, 0.55, { envMapIntensity: 0.4 }); });

    var gSpine = new T.BoxGeometry(0.07, 1.4, 0.32), gCover = new T.BoxGeometry(1, 1.4, 0.03), gPages = new T.BoxGeometry(0.92, 1.32, 0.26);
    var gBand = new T.BoxGeometry(0.076, 0.016, 0.33), gPlate = new T.PlaneGeometry(0.46, 0.13);
    var frame = new T.BufferGeometry().setFromPoints([new T.Vector3(-0.41, -0.58, 0), new T.Vector3(0.41, -0.58, 0), new T.Vector3(0.41, 0.58, 0), new T.Vector3(-0.41, 0.58, 0)]);
    var foot = new T.BufferGeometry().setFromPoints([new T.Vector3(-0.2, -0.3, 0), new T.Vector3(0.2, -0.3, 0)]);

    var items = [], i, d;
    function place(obj, z) {
      d = 10 - z;
      obj.position.set((R() - 0.5) * 2 * d * 0.85, (R() - 0.5) * 2 * d * 0.5, z);
      obj.rotation.set(R() * 6.28, R() * 6.28, R() * 6.28);
      root.add(obj);
      items.push({ o: obj, vy: 0.1 + R() * 0.2, rx: (R() - 0.5) * 0.4, ry: (R() - 0.5) * 0.4, rz: (R() - 0.5) * 0.3, lim: d * 0.55 });
    }
    for (i = 0; i < 22; i++) {
      var b = new T.Group();
      var sp = new T.Mesh(gSpine, covers[i % covers.length]); sp.position.x = -0.465; b.add(sp);
      var fc = new T.Mesh(gCover, covers[i % covers.length]); fc.position.z = 0.145; b.add(fc);
      var bc = new T.Mesh(gCover, covers[i % covers.length]); bc.position.z = -0.145; b.add(bc);
      var pgs = new T.Mesh(gPages, pageEdge); pgs.position.x = 0.015; b.add(pgs);
      [0.5, 0.42, -0.42, -0.5].forEach(function (y) { var bd = new T.Mesh(gBand, gold); bd.position.set(-0.465, y, 0); b.add(bd); });
      var fr = new T.LineLoop(frame, goldLine); fr.position.z = 0.162; b.add(fr);
      var ft = new T.Line(foot, goldLine); ft.position.z = 0.162; b.add(ft);
      var pl = new T.Mesh(gPlate, plateMat); pl.position.set(0, 0.2, 0.163); b.add(pl);
      b.scale.setScalar(0.65 + R() * 0.45);
      place(b, -13 + R() * 16);
    }
    var pgeos = [0, 1].map(function (v) {
      var g = new T.PlaneGeometry(0.9, 1.2, 12, 1), p = g.attributes.position;
      for (var n = 0; n < p.count; n++) { var x = p.getX(n); p.setZ(n, (v ? 0.14 : 0.08) * Math.sin((x + 0.45) * Math.PI * (v ? 1.3 : 0.9))); }
      g.computeVertexNormals(); return g;
    });
    for (i = 0; i < 26; i++) {
      var pm = new T.Mesh(pgeos[i % 2], pageSheet);
      pm.scale.setScalar(0.7 + R() * 0.55);
      place(pm, -13 + R() * 16);
    }

    var dust = makeDust(900, { x: 34, y: 18, z: 30 }, 0xd6b46a, 0xf6ecd0, 0.09, 11, ctx.glow);
    dust.position.z = -4; scene.add(dust);

    return {
      scene: scene, camera: camera,
      resize: function (w, h) { camera.aspect = w / h; camera.fov = w / h < 0.8 ? 62 : 50; camera.updateProjectionMatrix(); },
      update: function (t, dt, p) {
        var n, it;
        for (n = 0; n < items.length; n++) {
          it = items[n];
          it.o.position.y += it.vy * dt;
          it.o.rotation.x += it.rx * dt; it.o.rotation.y += it.ry * dt; it.o.rotation.z += it.rz * dt;
          if (it.o.position.y > it.lim) it.o.position.y = -it.lim;
        }
        stepDust(dust, t, dt, 0, 0.05, 0);
        camera.position.x += (p.x * 1.3 - camera.position.x) * 0.05;
        camera.position.y += (p.y * 0.8 - camera.position.y) * 0.05;
        camera.lookAt(0, 0, 0);
      },
      dispose: function () { disposeScene(scene); }
    };
  }

  /* -------------------------------------------------------------- 3. Armillary */
  function buildArmillary(ctx) {
    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x060a16, 0.01);
    scene.environment = ctx.env;
    var camera = new T.PerspectiveCamera(40, 1, 0.1, 220);
    camera.position.set(0, 0, 12);

    var rig = new T.Group(); scene.add(rig);
    var goldMat = standard(0xd9a94d, 1, 0.28, { envMapIntensity: 1.25 });
    var darkMat = standard(0xa87a2e, 1, 0.4, { envMapIntensity: 1.1 });
    var beadMat = standard(0xfff1c9, 0, 0.35, { emissive: 0xffc866, emissiveIntensity: 0.9 });
    var bandMat = new T.MeshBasicMaterial({ color: 0xd6b46a, transparent: true, opacity: 0.07, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false });
    var tickGeo = new T.BoxGeometry(0.01, 0.06, 0.01);
    var beadGeo = new T.SphereGeometry(0.075, 24, 16);
    var dummy = new T.Object3D();
    var P = Math.PI;
    var specs = [
      { r: 2.60, tube: 0.022, tilt: [P / 2, 0, 0],           spin: 0.08,  prec: 0.03,  ticks: 120, bead: true,  mat: goldMat },
      { r: 2.45, tube: 0.032, tilt: [0, 0, 0],               spin: -0.06, prec: 0.02,  ticks: 0,   bead: false, mat: goldMat },
      { r: 2.20, tube: 0.030, tilt: [0, P / 2, 0],           spin: 0.09,  prec: -0.025, ticks: 0,  bead: true,  mat: darkMat },
      { r: 1.90, tube: 0.046, tilt: [P / 3, P / 5, 0],       spin: -0.12, prec: 0.04,  ticks: 0,   bead: true,  mat: goldMat },
      { r: 1.60, tube: 0.028, tilt: [-P / 4, 0, P / 6],      spin: 0.16,  prec: -0.03, ticks: 90,  bead: false, mat: goldMat },
      { r: 1.25, tube: 0.036, tilt: [P / 2.4, P / 2.2, 0],   spin: -0.2,  prec: 0.05,  ticks: 0,   bead: true,  mat: darkMat },
      { r: 3.10, tube: 0.012, tilt: [P / 2.2, 0, 0.2],       spin: 0.03,  prec: 0.012, ticks: 180, bead: false, mat: goldMat, band: true }
    ];
    var nodes = specs.map(function (sp) {
      var tilt = new T.Group(); tilt.rotation.set(sp.tilt[0], sp.tilt[1], sp.tilt[2]);
      var spin = new T.Group(); tilt.add(spin);
      spin.add(new T.Mesh(new T.TorusGeometry(sp.r, sp.tube, 20, 240), sp.mat));
      if (sp.ticks) {
        var im = new T.InstancedMesh(tickGeo, goldMat, sp.ticks);
        for (var n = 0; n < sp.ticks; n++) {
          var a = n / sp.ticks * P * 2, tl = n % 6 === 0 ? 1.7 : 1;
          dummy.position.set(Math.cos(a) * sp.r, Math.sin(a) * sp.r, 0);
          dummy.rotation.set(0, 0, a - P / 2); dummy.scale.set(1, tl, 1); dummy.updateMatrix();
          im.setMatrixAt(n, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true; spin.add(im);
      }
      if (sp.band) spin.add(new T.Mesh(new T.RingGeometry(sp.r - 0.2, sp.r + 0.2, 180), bandMat));
      if (sp.bead) { var bd = new T.Mesh(beadGeo, beadMat); bd.position.set(sp.r, 0, 0); spin.add(bd); }
      rig.add(tilt);
      return { tilt: tilt, spin: spin, sp: sp };
    });

    // core
    var core = new T.Mesh(new T.SphereGeometry(0.3, 32, 24), new T.MeshBasicMaterial({ color: 0xffd98a }));
    rig.add(core);
    var g1 = glowSprite(ctx.glow, 0xffc86a, 2.6, 0.62, false); rig.add(g1);
    var g2 = glowSprite(ctx.glow, 0xd6a24c, 9, 0.22, false); rig.add(g2);
    var coreLight = new T.PointLight(0xffd699, 2.6, 16, 2); rig.add(coreLight);
    var gemGeo = new T.EdgesGeometry(new T.IcosahedronGeometry(0.62, 1));
    var gem = new T.LineSegments(gemGeo, new T.LineBasicMaterial({ color: 0xf1dca6, transparent: true, opacity: 0.55 }));
    rig.add(gem);

    // stars and haze
    var stars = makeDust(1500, { x: 1, y: 1, z: 1 }, 0xc9d4ff, 0xf1dca6, 0.35, 5, ctx.glow);
    (function () {
      var pos = stars.geometry.attributes.position.array, r = rng(9);
      for (var n = 0; n < pos.length / 3; n++) {
        var u = r() * 2 - 1, th = r() * 6.2832, rad = 30 + r() * 45, s = Math.sqrt(1 - u * u);
        pos[n * 3] = rad * s * Math.cos(th); pos[n * 3 + 1] = rad * u; pos[n * 3 + 2] = rad * s * Math.sin(th);
      }
      stars.geometry.attributes.position.needsUpdate = true;
      stars.material.fog = false;
    })();
    scene.add(stars);
    var neb1 = glowSprite(ctx.glow, 0x2a46b8, 80, 0.24, false); neb1.position.set(-20, 9, -44); scene.add(neb1);
    var neb2 = glowSprite(ctx.glow, 0xb48a3c, 70, 0.13, false); neb2.position.set(24, -9, -48); scene.add(neb2);
    var dust = makeDust(320, { x: 16, y: 11, z: 12 }, 0xd6b46a, 0xf6ecd0, 0.07, 13, ctx.glow);
    scene.add(dust);

    function layout(w, h) {
      var a = w / h;
      if (a > 1.25) { rig.position.set(Math.min(3.6, (a - 1.2) * 6), 0, 0); rig.scale.setScalar(1); }
      else { rig.position.set(0, -0.9, 0); rig.scale.setScalar(Math.min(1, 1.3 * a)); }
    }
    return {
      scene: scene, camera: camera,
      resize: function (w, h) { camera.aspect = w / h; camera.updateProjectionMatrix(); layout(w, h); },
      update: function (t, dt, p) {
        nodes.forEach(function (nd) { nd.spin.rotation.z += nd.sp.spin * dt; nd.tilt.rotation.y += nd.sp.prec * dt; nd.tilt.rotation.x += nd.sp.prec * 0.6 * dt; });
        gem.rotation.y -= 0.12 * dt; gem.rotation.x += 0.07 * dt;
        var pulse = 1 + Math.sin(t * 1.3) * 0.05;
        g1.scale.set(2.6 * pulse, 2.6 * pulse, 1);
        coreLight.intensity = 2.6 + Math.sin(t * 1.3) * 0.3;
        rig.rotation.y += ((p.x * 0.32 + Math.sin(t * 0.15) * 0.12) - rig.rotation.y) * 0.04;
        rig.rotation.x += ((-p.y * 0.2) - rig.rotation.x) * 0.04;
        stars.rotation.y += 0.004 * dt * 10; stars.rotation.x = Math.sin(t * 0.03) * 0.05;
        stepDust(dust, t, dt, 0, 0.04, 0);
      },
      dispose: function () { disposeScene(scene); }
    };
  }

  /* ---------------------------------------------------------------------- 4. Nave */
  function buildNave(ctx) {
    var L = 6, N = 18, W = 4.6, camZ = 6, SPEED = 1.4, VAULT_Y = 6.4;
    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x060a18, 0.036);
    scene.environment = ctx.env;
    var camera = new T.PerspectiveCamera(58, 1, 0.1, 170);
    camera.position.set(0, 1.9, camZ);

    scene.add(new T.HemisphereLight(0x6f84cc, 0x0a1030, 0.62));
    var follow = new T.PointLight(0xffd090, 1.7, 28, 1.5); follow.position.set(0, 4.6, camZ - 4); scene.add(follow);
    var fill = new T.PointLight(0x4a6cff, 0.7, 30, 1.8); fill.position.set(0, 2, camZ - 14); scene.add(fill);

    // materials
    var anis = ctx.renderer.capabilities.getMaxAnisotropy ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()) : 1;
    var fc = document.createElement('canvas'); fc.width = fc.height = 256;
    var fg = fc.getContext('2d');
    fg.fillStyle = '#081027'; fg.fillRect(0, 0, 256, 256);
    fg.strokeStyle = 'rgba(214,180,106,.55)'; fg.lineWidth = 3; fg.strokeRect(1.5, 1.5, 253, 253);
    fg.strokeStyle = 'rgba(214,180,106,.28)'; fg.lineWidth = 1.5; fg.strokeRect(14, 14, 228, 228);
    fg.fillStyle = 'rgba(214,180,106,.5)';
    fg.beginPath(); fg.moveTo(128, 104); fg.lineTo(152, 128); fg.lineTo(128, 152); fg.lineTo(104, 128); fg.closePath(); fg.fill();
    var floorTex = new T.CanvasTexture(fc); floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.anisotropy = anis;
    floorTex.repeat.set(2 * W / 3, L / 3);
    var floorMat = standard(0xffffff, 0.55, 0.5, { map: floorTex, envMapIntensity: 0.55 });
    var wallMat = standard(0x0b1534, 0.1, 0.9);
    var plankMat = standard(0x3b2f1a, 0.35, 0.5);
    var trimMat = new T.MeshBasicMaterial({ color: 0xd6b46a });
    var pillarMat = standard(0x0e1a3d, 0.2, 0.6);
    var goldMat = standard(0xd9b86f, 1, 0.3, { envMapIntensity: 1.3 });
    var vaultMat = standard(0x0a1330, 0.1, 0.92, { side: T.BackSide });
    var bookMat = standard(0xffffff, 0.05, 0.65, { envMapIntensity: 0.22 });
    var bandMat = standard(0xd6b46a, 0.9, 0.35);
    var lampMat = new T.MeshBasicMaterial({ color: 0xffe0a0 });
    var chainMat = new T.LineBasicMaterial({ color: 0xd6b46a, transparent: true, opacity: 0.6 });

    // shared geometries
    var gFloor = new T.PlaneGeometry(2 * W, L); gFloor.rotateX(-Math.PI / 2);
    var gWall = new T.PlaneGeometry(L, VAULT_Y);
    var gUnit = new T.BoxGeometry(1, 1, 1);
    var gPillar = new T.BoxGeometry(0.62, VAULT_Y, 0.62), gCap = new T.BoxGeometry(0.78, 0.14, 0.78);
    var gRib = new T.TorusGeometry(W, 0.11, 10, 72, Math.PI), gRib2 = new T.TorusGeometry(W - 0.3, 0.03, 6, 72, Math.PI);
    var gVault = new T.CylinderGeometry(W, W, L, 40, 1, true, Math.PI / 2, Math.PI); gVault.rotateX(Math.PI / 2);
    var gLamp = new T.SphereGeometry(0.13, 16, 12);
    var gChain = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, 0), new T.Vector3(0, 2.2, 0)]);
    var lineGeo = new T.PlaneGeometry(0.05, L); lineGeo.rotateX(-Math.PI / 2);
    var crossGeo = new T.PlaneGeometry(2 * W, 0.05); crossGeo.rotateX(-Math.PI / 2);

    var palette = ['#101f4a', '#0c1a3f', '#16295c', '#0a2236', '#1d1633', '#262043', '#2f3e66', '#33181f', '#c9a45c', '#cdbf9a'].map(function (c) { return new T.Color(c); });
    var segs = [], dummy = new T.Object3D(), col = new T.Color();

    function makeSegment(index) {
      var R = rng(100 + index * 7), seg = new T.Group(), s, row, b;
      var fl = new T.Mesh(gFloor, floorMat); fl.position.set(0, 0, -L / 2); seg.add(fl);
      [-1.6, 1.6].forEach(function (x) { var ln = new T.Mesh(lineGeo, trimMat); ln.position.set(x, 0.01, -L / 2); seg.add(ln); });
      var cr = new T.Mesh(crossGeo, trimMat); cr.position.set(0, 0.012, 0); seg.add(cr);

      [-1, 1].forEach(function (side) {
        var wl = new T.Mesh(gWall, wallMat); wl.rotation.y = -side * Math.PI / 2; wl.position.set(side * W, VAULT_Y / 2, -L / 2); seg.add(wl);
      });

      // books and planks
      var books = [], levels = [0.06, 1.1, 2.15, 3.2, 4.25, 5.3];
      [-1, 1].forEach(function (side) {
        levels.forEach(function (lv) {
          var z = -0.4;
          while (z > -L + 0.4) {
            var w = 0.08 + R() * 0.12;
            if (R() < 0.07) { z -= 0.3; continue; }
            books.push({ side: side, y: lv, z: z - w / 2, w: w, h: 0.55 + R() * 0.4, c: (function () { var q = R(); return q < 0.07 ? 8 : q < 0.12 ? 9 : Math.floor(R() * 8); })(), band: R() < 0.4 ? 0.2 + R() * 0.6 : -1 });
            z -= w + 0.008;
          }
        });
      });
      var bm = new T.InstancedMesh(gUnit, bookMat, books.length), bandList = [];
      for (b = 0; b < books.length; b++) {
        var bk = books[b];
        dummy.position.set(bk.side * (W - 0.27), bk.y + 0.03 + bk.h / 2, bk.z);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(0.42, bk.h, bk.w); dummy.updateMatrix();
        bm.setMatrixAt(b, dummy.matrix);
        col.copy(palette[bk.c]); bm.setColorAt(b, col);
        if (bk.band >= 0) bandList.push(bk);
      }
      bm.instanceMatrix.needsUpdate = true; if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
      seg.add(bm);
      var bnd = new T.InstancedMesh(gUnit, bandMat, Math.max(1, bandList.length));
      bandList.forEach(function (bk, n) {
        dummy.position.set(bk.side * (W - 0.27 - 0.001 * 0), bk.y + 0.03 + bk.h * bk.band, bk.z);
        dummy.scale.set(0.425, 0.03, bk.w * 1.02); dummy.updateMatrix(); bnd.setMatrixAt(n, dummy.matrix);
      });
      bnd.count = bandList.length; bnd.instanceMatrix.needsUpdate = true; seg.add(bnd);

      var pl = new T.InstancedMesh(gUnit, plankMat, levels.length * 2), tr = new T.InstancedMesh(gUnit, trimMat, levels.length * 2), n2 = 0;
      [-1, 1].forEach(function (side) {
        levels.forEach(function (lv) {
          dummy.rotation.set(0, 0, 0);
          dummy.position.set(side * (W - 0.34), lv, -L / 2); dummy.scale.set(0.68, 0.06, L); dummy.updateMatrix(); pl.setMatrixAt(n2, dummy.matrix);
          dummy.position.set(side * (W - 0.67), lv + 0.005, -L / 2); dummy.scale.set(0.02, 0.025, L); dummy.updateMatrix(); tr.setMatrixAt(n2, dummy.matrix);
          n2++;
        });
      });
      pl.instanceMatrix.needsUpdate = true; tr.instanceMatrix.needsUpdate = true; seg.add(pl); seg.add(tr);

      // pillars + capitals
      [-1, 1].forEach(function (side) {
        var pi = new T.Mesh(gPillar, pillarMat); pi.position.set(side * W, VAULT_Y / 2, 0); seg.add(pi);
        var c1 = new T.Mesh(gCap, goldMat); c1.position.set(side * W, VAULT_Y, 0); seg.add(c1);
        var c2 = new T.Mesh(gCap, goldMat); c2.position.set(side * W, 0.07, 0); seg.add(c2);
      });

      // ribs, vault, lamp
      var rib = new T.Mesh(gRib, goldMat); rib.position.set(0, VAULT_Y, 0); seg.add(rib);
      var rib2 = new T.Mesh(gRib2, trimMat); rib2.position.set(0, VAULT_Y, 0.02); seg.add(rib2);
      var vault = new T.Mesh(gVault, vaultMat); vault.position.set(0, VAULT_Y, -L / 2); seg.add(vault);
      var ch = new T.Line(gChain, chainMat); ch.position.set(0, VAULT_Y + W - 2.3, -L / 2); seg.add(ch);
      var lamp = new T.Mesh(gLamp, lampMat); lamp.position.set(0, VAULT_Y + W - 2.45, -L / 2); seg.add(lamp);
      var lg = glowSprite(ctx.glow, 0xffd896, 2.8, 0.55, true); lg.position.copy(lamp.position); seg.add(lg);
      return seg;
    }
    for (var i = 0; i < N; i++) {
      var sg = makeSegment(i); sg.position.z = camZ + L - i * L; scene.add(sg); segs.push(sg);
    }

    var endGlow = glowSprite(ctx.glow, 0xffd9a0, 46, 0.5, false); endGlow.position.set(0, 3.2, camZ - N * L - 14); scene.add(endGlow);
    var endCore = glowSprite(ctx.glow, 0xfff1cc, 13, 0.65, false); endCore.position.set(0, 3.0, camZ - N * L - 13); scene.add(endCore);

    var dust = makeDust(700, { x: 2 * W, y: 9, z: N * L }, 0xd6b46a, 0xf6ecd0, 0.075, 17, ctx.glow);
    dust.position.set(0, 4.5, camZ - N * L / 2); scene.add(dust);

    return {
      scene: scene, camera: camera,
      resize: function (w, h) { camera.aspect = w / h; camera.fov = w / h < 0.8 ? 72 : 58; camera.updateProjectionMatrix(); },
      update: function (t, dt, p) {
        var n, sg;
        for (n = 0; n < segs.length; n++) {
          sg = segs[n]; sg.position.z += SPEED * dt;
          if (sg.position.z - L > camZ) sg.position.z -= N * L;
        }
        stepDust(dust, t, dt, 0, 0.02, SPEED * 0.8);
        camera.position.x += (p.x * 0.7 - camera.position.x) * 0.05;
        camera.position.y += ((1.9 + p.y * 0.3 + Math.sin(t * 0.9) * 0.025) - camera.position.y) * 0.05;
        camera.lookAt(p.x * 1.2, 2.7 + p.y * 0.5, camZ - 40);
      },
      dispose: function () { disposeScene(scene); }
    };
  }

  /* --------------------------------------------------------------- engine/loop */
  var SCENES = {
    graphic: { build: null },
    scriptorium: { build: buildScriptorium },
    armillary: { build: buildArmillary },
    nave: { build: buildNave }
  };
  var ORDER = ['graphic', 'scriptorium', 'armillary', 'nave'];
  var active = null, raf = 0, paused = !!reduceMq.matches, tAcc = 0, last = 0, token = 0, current = null;
  var pointer = { x: 0, y: 0, tx: 0, ty: 0, last: 0 };
  var perf = { n: 0, sum: 0 };

  window.addEventListener('pointermove', function (e) {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = -(e.clientY / window.innerHeight - 0.5) * 2;
    pointer.last = performance.now();
  }, { passive: true });

  function stepPointer(dt, t) {
    var idle = performance.now() - pointer.last > 3500, tx = pointer.tx, ty = pointer.ty;
    if (idle) { tx = Math.sin(t * 0.13) * 0.45; ty = Math.cos(t * 0.1) * 0.25; }
    var k = Math.min(1, dt * 2.2);
    pointer.x += (tx - pointer.x) * k; pointer.y += (ty - pointer.y) * k;
  }

  function ensureRenderer() {
    if (!gl.ok) return false;
    if (gl.renderer) return true;
    try {
      var r = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      r.setClearColor(0x060a16, 1);
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.2;
      gl.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      r.setPixelRatio(gl.dpr);
      r.setSize(window.innerWidth, window.innerHeight, false);
      gl.renderer = r;
      gl.ctx = { renderer: r, glow: makeGlowTexture(), env: makeEnv(r) };
      canvas.addEventListener('webglcontextlost', function (e) {
        e.preventDefault(); gl.ok = false; stopLoop(); teardown();
        say('The 3D view was interrupted by the browser. Showing the graphic background.');
        select('graphic');
      });
      return true;
    } catch (err) {
      console.error(err); gl.ok = false; gl.renderer = null; return false;
    }
  }

  function startLoop() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  function stopLoop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!active || paused) { last = now; return; }
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    tAcc += dt; stepPointer(dt, tAcc);
    active.api.update(tAcc, dt, pointer);
    gl.renderer.render(active.api.scene, active.api.camera);
    perf.n++; perf.sum += dt;
    if (perf.n >= 90) {
      if (perf.sum / perf.n > 0.034 && gl.dpr > 1) {
        gl.dpr = Math.max(1, gl.dpr - 0.25); gl.renderer.setPixelRatio(gl.dpr);
        gl.renderer.setSize(window.innerWidth, window.innerHeight, false);
      }
      perf.n = 0; perf.sum = 0;
    }
  }
  function renderOnce() {
    if (!active) return;
    stepPointer(0.016, tAcc);
    active.api.update(tAcc, 0.016, pointer);
    gl.renderer.render(active.api.scene, active.api.camera);
  }
  function teardown() {
    if (active) { try { active.api.dispose(); } catch (e) { console.error(e); } active = null; }
  }

  function setPauseUI() {
    var btn = $('#pause'), is3d = current && current !== 'graphic';
    btn.disabled = !is3d;
    btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    $('#pauseLabel').textContent = paused ? 'Play motion' : 'Pause motion';
    $('#pauseIcon').setAttribute('d', paused ? 'M3 2l9 5-9 5z' : 'M3 2h3v10H3zM8 2h3v10H8z');
  }
  function setRadios(id) {
    document.querySelectorAll('.opt').forEach(function (b) {
      var on = b.getAttribute('data-id') === id;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
  }

  function select(id, opts) {
    if (!SCENES[id]) id = 'graphic';
    var my = ++token; current = id; setRadios(id); setPauseUI();
    store('scholi-read-backdrop', id);
    if (!(opts && opts.fromHash)) { try { history.replaceState(null, '', '#' + id); } catch (e) { /* hash is optional */ } }
    if (id !== 'graphic' && !ensureRenderer()) {
      say('3D backgrounds need WebGL, which is not available here. Showing the graphic background.');
      current = 'graphic'; setRadios('graphic'); setPauseUI(); id = 'graphic';
    } else if (id !== 'graphic') { say(''); }
    canvas.classList.remove('on');
    var delay = active ? 520 : (id === 'graphic' ? 0 : 60);
    return wait(delay).then(function () {
      if (my !== token) return;
      teardown();
      if (id === 'graphic') { stopLoop(); return; }
      try {
        var api = SCENES[id].build(gl.ctx);
        api.resize(window.innerWidth, window.innerHeight);
        active = { id: id, api: api };
        tAcc = 0; perf.n = 0; perf.sum = 0;
        renderOnce(); startLoop();
        window.requestAnimationFrame(function () { if (my === token) canvas.classList.add('on'); });
      } catch (err) {
        console.error(err); teardown(); stopLoop();
        say('That 3D background could not start. Showing the graphic background.');
        current = 'graphic'; setRadios('graphic'); setPauseUI();
      }
    });
  }

  /* ------------------------------------------------------------------ controls */
  $('#opts').addEventListener('click', function (e) {
    var b = e.target.closest('.opt'); if (b) select(b.getAttribute('data-id'));
  });
  $('#opts').addEventListener('keydown', function (e) {
    var i = ORDER.indexOf(current), n = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = ORDER[(i + 1) % ORDER.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = ORDER[(i + ORDER.length - 1) % ORDER.length];
    if (n) { e.preventDefault(); select(n); document.querySelector('.opt[data-id="' + n + '"]').focus(); }
  });
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= ORDER.length) select(ORDER[n - 1]);
  });
  $('#pause').addEventListener('click', function () {
    paused = !paused; setPauseUI();
    if (!paused) { last = performance.now(); }
  });
  window.addEventListener('hashchange', function () {
    var id = location.hash.slice(1);
    if (SCENES[id] && id !== current) select(id, { fromHash: true });
  });
  var resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      layoutGraphic();
      if (gl.renderer) gl.renderer.setSize(window.innerWidth, window.innerHeight, false);
      if (active) { active.api.resize(window.innerWidth, window.innerHeight); if (paused) renderOnce(); }
    }, 80);
  });
