// The SiswaSpecs mascot in 3D (owner, 2026-12-28), drawn with three.js: no pictures and
// no model file. A workshop only: the site never loads this file or three.js. It ships the
// pictures that scripts/make-mascot.mjs takes of it (docs/specs/mascot-3d.md).
import * as THREE from 'three';

const LIGHT = new THREE.Vector3(-0.72, 0.6, 0.36).normalize();

// Fur: many thin copies of the body, each a little bigger. A small height map, drawn once at the
// start, says how far up each hair reaches: hairs taper to a point and lean together into tufts.
let hairMap;
function hairs() {
  if (hairMap) return hairMap;
  const N = 256,
    HAIRS = 36,
    TUFTS = 9,
    data = new Uint8Array(N * N * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const wrap = (d) => d - Math.round(d);
  const tufts = Array.from({ length: TUFTS * TUFTS }, (_, i) => [
    ((i % TUFTS) + 0.15 + rnd() * 0.7) / TUFTS,
    (Math.floor(i / TUFTS) + 0.15 + rnd() * 0.7) / TUFTS,
    0.62 + rnd() * 0.38,
  ]);
  const cells = Array.from({ length: HAIRS * HAIRS }, (_, i) => {
    const x = ((i % HAIRS) + rnd()) / HAIRS,
      y = (Math.floor(i / HAIRS) + rnd()) / HAIRS;
    let best = 9,
      to;
    for (const f of tufts) {
      const d = Math.hypot(wrap(f[0] - x), wrap(f[1] - y));
      if (d < best) {
        best = d;
        to = f;
      }
    }
    return {
      x,
      y,
      dx: wrap(to[0] - x) * 0.6,
      dy: wrap(to[1] - y) * 0.6,
      top: to[2] * (1 - 0.5 * Math.min(1, best * TUFTS)) * (0.62 + rnd() * 0.38),
      tone: rnd(),
    };
  });
  const R = 1.05 / HAIRS;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N,
        v = (j + 0.5) / N;
      let high = 0,
        tone = 0.5;
      const ci = Math.floor(u * HAIRS),
        cj = Math.floor(v * HAIRS);
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const c = cells[((cj + b + HAIRS) % HAIRS) * HAIRS + ((ci + a + HAIRS) % HAIRS)];
          for (let s = 1; s > 0; s -= 0.2) {
            const h = c.top * s;
            if (h <= high) break;
            const d = Math.hypot(wrap(u - c.x - c.dx * h), wrap(v - c.y - c.dy * h));
            if (d < R * (1.02 - s)) {
              high = h;
              tone = c.tone;
              break;
            }
          }
        }
      data.set([high * 255, tone * 255, 0, 255], (j * N + i) * 4);
    }
  hairMap = new THREE.DataTexture(data, N, N);
  hairMap.wrapS = hairMap.wrapT = THREE.RepeatWrapping;
  hairMap.magFilter = THREE.LinearFilter;
  hairMap.minFilter = THREE.LinearMipmapLinearFilter;
  hairMap.generateMipmaps = true;
  hairMap.needsUpdate = true;
  return hairMap;
}
const furVertex = `
  attribute float shell;
  uniform float length_; uniform vec3 swing, touch, stroke; uniform float time, trim, cap, press;
  varying float h; varying vec3 dir; varying vec3 lit; varying float rim, parted;
  float wave(vec3 p) { return sin(p.x * 5.1 + 1.3) * sin(p.y * 4.3 + .7) * sin(p.z * 4.7 + 2.1); }
  void main() {
    dir = normalize(position); h = shell;
    float long_ = length_ * (1. + .26 * wave(dir * 1.7) + .2 * wave(dir * 4.1 + 3.));
    // Shorter round the face, so the eyes sit in the fur and not above it.
    if (trim > 0.) long_ *= mix(.34, 1., smoothstep(.2, .74, distance(dir, normalize(vec3(0., -.02, 1.)))));
    long_ *= mix(1., .12, cap * smoothstep(.62, .78, dir.y)); // flat under the cap
    // A hand on the fur: hairs lie down and away from it, and follow the stroke.
    parted = press * smoothstep(.6, .04, distance(dir, touch));
    vec3 bend = vec3(wave(dir * 1.9 + 9.) * .8, wave(dir * 2.4 + 4.) * .6 - .5, wave(dir * 2.1) * .8) * .6 + swing + .05 * sin(time * 1.7 + dir * 4.);
    bend = mix(bend, normalize(dir - touch + .001) * 1.5 + stroke, parted);
    vec3 p = position + normal * (long_ * h * (1. - .5 * parted) - .06 * parted) + bend * long_ * h * h;
    lit = normalize(mat3(modelMatrix) * normal);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
    gl_Position = projectionMatrix * view;
  }`;
const furFragment = `
  uniform sampler2D map; uniform float density; uniform vec3 light, high, mid, low, deep, pale; uniform float capShade, cap, blush, plain; uniform vec3 cheeks[2];
  varying float h; varying vec3 dir; varying vec3 lit; varying float rim, parted;
  void main() {
    vec3 a = abs(dir); vec2 uv; float side;
    if (a.x > a.y && a.x > a.z) { uv = dir.yz / a.x; side = 1. + step(0., dir.x); }
    else if (a.y > a.z) { uv = dir.xz / a.y; side = 3. + step(0., dir.y); }
    else { uv = dir.xy / a.z; side = 5. + step(0., dir.z); }
    vec3 w = fwidth(dir);
    float lod = log2(max(length(w) * density * 128., 1.)) - .6;
    vec2 hair = textureLod(map, atan(uv) * .6366 * density + side * .37, max(lod, 0.)).rg;
    float cover = h < .01 ? 1. : smoothstep(-.09, .09, hair.r - h);
    if (cover < .03) discard;
    // Broad, soft light first, like the drawing. Hair detail only shows towards the edge.
    float k = dot(normalize(lit), light) * .5 + .5;
    vec3 c = mix(deep, low, smoothstep(.08, .42, k));
    c = mix(c, mid, smoothstep(.4, .76, k));
    c = mix(c, high, smoothstep(.72, 1., k));
    // Shade goes warm, never grey: darker fur is more orange.
    float detail = max(mix(.3, 1., smoothstep(.3, .9, rim)), parted);
    float shade = detail * (mix(.42, 0., smoothstep(0., .8, h)) + (.5 - hair.g) * .22) + parted * .12;
    c *= mix(vec3(1.), vec3(.93, .72, .42), shade);
    c = mix(c, pale, .8 * pow(rim, 1.5) * smoothstep(.56, .9, k) * smoothstep(-.2, .6, h));  // light through the tips
    c = mix(c, c * vec3(.68, .6, .74), cap * capShade * smoothstep(.5, .8, dir.y));
    float cheek = smoothstep(.24, .0, min(distance(dir, cheeks[0]), distance(dir, cheeks[1])));
    c = mix(c, vec3(1., .26, .16), blush * cheek * .42);
    gl_FragColor = vec4(c, cover);
    #include <colorspace_fragment>
    if (plain > 0.) gl_FragColor.rgb = vec3(1.);
    gl_FragColor.rgb *= cover;
  }`;

// The body is a soft, rounded block, like the drawing, not a ball. skin() gives the point and
// the direction the fur grows in, for any direction out from the middle.
const BODY = [1.24, 1.0, 1.1],
  ROUND = 2.5;
function skin(x, y, z, [a, b, c] = BODY, n = ROUND) {
  const s = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (-1 / n),
    wide = 1 - 0.11 * Math.max(-0.8, y * s);
  const at = new THREE.Vector3(x * s * a * wide, y * s * b, z * s * c * wide),
    g = (v, q) => (Math.sign(v) * Math.abs(v * s) ** (n - 1)) / q;
  return { at, up: new THREE.Vector3(g(x, a), g(y, b) + 0.05, g(z, c)).normalize() };
}

function fur(shape, round, { shells, long, density, capShade = 0 }) {
  const big = shape[0] > 0.6,
    ball = new THREE.IcosahedronGeometry(1, big ? 16 : 7);
  const at = ball.attributes.position,
    out = ball.attributes.normal;
  for (let i = 0; i < at.count; i++) {
    const p = skin(at.getX(i), at.getY(i), at.getZ(i), shape, round);
    at.setXYZ(i, ...p.at);
    out.setXYZ(i, ...p.up);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', at);
  g.setAttribute('normal', out);
  g.instanceCount = shells;
  g.setAttribute(
    'shell',
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: shells }, (_, i) => i / (shells - 1)),
      1,
    ),
  );
  const c = (x) => ({ value: new THREE.Color(x) }),
    v = () => ({ value: new THREE.Vector3() });
  const cheek = (s) => {
    const e = -0.09,
      a = s * 0.43;
    return skin(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).at.normalize();
  };
  // Layers are drawn from the inside out, so soft hairs can blend over whatever is behind them.
  const m = new THREE.ShaderMaterial({
    vertexShader: furVertex,
    fragmentShader: furFragment,
    transparent: true,
    depthWrite: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      map: { value: hairs() },
      length_: { value: long },
      density: { value: density },
      swing: v(),
      touch: { value: new THREE.Vector3(0, 0, 1) },
      stroke: v(),
      press: { value: 0 },
      blush: { value: 0 },
      plain: { value: 0 },
      cheeks: { value: [cheek(-1), cheek(1)] },
      time: { value: 0 },
      light: { value: LIGHT },
      capShade: { value: capShade },
      cap: { value: capShade ? 1 : 0 },
      trim: { value: capShade },
      high: c('#fedc70'),
      mid: c('#fdbf52'),
      low: c('#fa9f38'),
      deep: c('#ec8733'),
      pale: c('#fff3a0'),
    },
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = big ? 1 : 2;
  return mesh;
}

// A flat box with round corners.
function slab(w, h, d, r, bevel = 0.012) {
  const s = new THREE.Shape(),
    x = w / 2,
    y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, -d / 2);
  return g;
}
const metal = (color, rough = 0.5, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness });
const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
};
function star(r) {
  const s = new THREE.Shape();
  s.moveTo(0, r);
  for (const [x, y] of [
    [r * 0.8, 0],
    [0, -r],
    [-r * 0.8, 0],
    [0, r],
  ])
    s.quadraticCurveTo(r * 0.2 * Math.sign(x || s.currentPoint.x), r * 0.2 * Math.sign(y || s.currentPoint.y), x, y);
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false });
}

function cap() {
  const all = new THREE.Group(),
    board = metal('#2b2930', 0.72),
    gold = metal('#f3b63c', 0.42, 0.1);
  gold.emissive.set('#6b3f00');
  all.add(mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.3, 40), board, 0, 0.04, 0));
  const top = new THREE.Group();
  top.position.y = 0.21;
  top.rotation.y = Math.PI / 4;
  const flat = slab(1.5, 1.5, 0.035, 0.03);
  flat.rotateX(Math.PI / 2);
  const trim = slab(1.52, 1.52, 0.012, 0.03, 0.008);
  trim.rotateX(Math.PI / 2);
  top.add(mesh(trim, gold, 0, -0.035, 0), mesh(flat, board));
  const knob = mesh(new THREE.SphereGeometry(0.075, 20, 12), gold, 0, 0.045, 0);
  knob.scale.y = 0.5;
  top.add(knob);
  const cord = new THREE.CylinderGeometry(0.018, 0.018, 1, 10);
  cord.rotateX(Math.PI / 2);
  cord.translate(0, 0, 0.5);
  const run = mesh(cord, gold, 0, 0.045, 0),
    corner = new THREE.Vector3(0.5, 0.045, 0.76);
  run.lookAt(corner);
  run.scale.z = corner.length();
  top.add(run);
  const from = new THREE.Group(),
    hang = new THREE.Group();
  from.position.copy(corner);
  from.rotation.y = -Math.PI / 4;
  from.add(hang);
  const down = new THREE.CylinderGeometry(0.016, 0.016, 0.36, 10);
  down.translate(0, -0.18, 0);
  const tuft = new THREE.CylinderGeometry(0.04, 0.1, 0.22, 16);
  tuft.translate(0, -0.49, 0);
  hang.add(mesh(down, gold), mesh(new THREE.SphereGeometry(0.055, 16, 12), gold, 0, -0.38, 0), mesh(tuft, gold));
  top.add(from);
  all.add(top);
  return { all, hang };
}

// A slim silver laptop. Its proportions, black screen edge, dark keyboard and opening lid follow
// Ksenia Kondrashova's "Minimal Three.js Laptop Template" (MIT, codepen.io/ksenia-k/pen/gOEgyaj);
// the shapes are drawn here, with the SiswaSpecs star in place of a logo.
function laptop() {
  const all = new THREE.Group(),
    flat = (color) => new THREE.MeshBasicMaterial({ color });
  const W = 1.42,
    D = 1.0,
    gold = flat('#f6b93b'),
    edge = flat('#b27a1c');
  const lay = (geo, mat, x, y, z) => {
    geo.rotateX(-Math.PI / 2);
    const o = mesh(geo, mat, x, y, z);
    all.add(o);
    return o;
  };
  // Silver that is lighter at the top left, like brushed metal under a lamp.
  const silver = (geo, from, to, wide, tall) => {
    const at = geo.attributes.position,
      tint = new Float32Array(at.count * 3),
      p = new THREE.Color(from),
      q = new THREE.Color(to),
      c = new THREE.Color();
    for (let i = 0; i < at.count; i++)
      c.lerpColors(p, q, THREE.MathUtils.clamp(0.5 + (at.getX(i) / wide) * 0.55 - (at.getY(i) / tall) * 0.55, 0, 1)).toArray(tint, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    return geo;
  };
  const tinted = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Body: thin, round corners, bright top edge, a notch to lift the lid with, dark feet.
  lay(slab(W, D, 0.03, 0.075, 0.008), [flat('#84868d'), flat('#a3a5ac')], 0, -0.035, 0);
  lay(slab(W, D, 0.006, 0.075, 0.006), [flat('#d6d7db'), flat('#f3f3f6')], 0, -0.012, 0);
  lay(silver(slab(W - 0.02, D - 0.02, 0.001, 0.07, 0.001), '#dfe0e4', '#bfc1c8', W, D), tinted, 0, -0.0015, 0);
  all.add(mesh(new THREE.BoxGeometry(0.22, 0.014, 0.012), flat('#6d6f77'), 0, -0.012, -D / 2 - 0.004));
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      all.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14), flat('#1c1d21'), x * (W / 2 - 0.12), -0.064, z * (D / 2 - 0.12)));
  // Keyboard: a dark tray, keys of real widths with small white marks, then the touchpad.
  const kw = W * 0.87,
    kd = D * 0.46,
    kz = D / 2 - 0.09 - kd / 2;
  lay(slab(kw, kd, 0.002, 0.02, 0.001), flat('#17181c'), 0, 0.002, kz);
  const rows = [
    Array(14).fill(1),
    [...Array(13).fill(1), 1.5],
    [1.5, ...Array(12).fill(1), 1.1],
    [1.8, ...Array(11).fill(1), 1.8],
    [2.3, ...Array(10).fill(1), 2.3],
    [1, 1, 1.2, 1.2, 5.6, 1.2, 1, 1, 1],
  ];
  const ink = document.createElement('canvas');
  ink.width = 1024;
  ink.height = Math.round((1024 * kd) / kw);
  const k = ink.getContext('2d'),
    rh = (ink.height - 16) / 6;
  k.textAlign = 'center';
  k.textBaseline = 'middle';
  k.font = '600 22px sans-serif';
  k.fillStyle = '#17181c';
  k.fillRect(0, 0, 1024, ink.height);
  const letters = ['', '`1234567890-=', ' QWERTYUIOP[]', ' ASDFGHJKL;', ' ZXCVBNM,.', ''];
  rows.forEach((row, j) => {
    const unit = 1008 / row.reduce((a, b) => a + b);
    let x = 8;
    row.forEach((n, i) => {
      k.fillStyle = '#2f3138';
      k.beginPath();
      k.roundRect(x + 3, 8 + j * rh + 3, n * unit - 6, rh - 6, 7);
      k.fill();
      k.fillStyle = '#e9eaee';
      const mark = (letters[j][i] || '').trim();
      if (mark) k.fillText(mark, x + (n * unit) / 2, 9 + j * rh + rh / 2);
      x += n * unit;
    });
  });
  const marks = new THREE.CanvasTexture(ink);
  marks.colorSpace = THREE.SRGBColorSpace;
  marks.anisotropy = 8;
  // The person at this keyboard sits behind the lid, so the rows read from the mascot's side.
  const keys = new THREE.PlaneGeometry(kw - 0.02, kd - 0.02);
  keys.rotateZ(Math.PI);
  lay(keys, new THREE.MeshBasicMaterial({ map: marks }), 0, 0.0055, kz);
  lay(slab(0.5, 0.3, 0.001, 0.025, 0.001), flat('#a9abb2'), 0, 0.001, -D / 2 + 0.2);
  lay(slab(0.488, 0.288, 0.001, 0.022, 0.001), flat('#d9dade'), 0, 0.003, -D / 2 + 0.2);
  // Lid: as big as the body.
  const w = W,
    h = D * 0.97,
    lid = new THREE.Group();
  lid.position.set(0, 0.012, D / 2 - 0.02);
  const pic = document.createElement('canvas');
  pic.width = 512;
  pic.height = 330;
  const g = pic.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 512, 330);
  sky.addColorStop(0, '#fff3d2');
  sky.addColorStop(1, '#ffc457');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 330);
  g.fillStyle = '#ffffffd0';
  g.beginPath();
  g.roundRect(40, 60, 190, 210, 18);
  g.roundRect(262, 60, 210, 210, 18);
  g.fill();
  g.fillStyle = '#2b2930';
  for (const [x, y, n] of [
    [62, 92, 120],
    [284, 92, 90],
    [284, 128, 160],
    [284, 156, 130],
    [284, 184, 150],
  ])
    g.fillRect(x, y, n, 10);
  g.fillStyle = '#ef9a1f';
  g.beginPath();
  g.roundRect(284, 222, 100, 24, 12);
  g.fill();
  g.translate(135, 185);
  g.scale(1.6, 1.6);
  g.beginPath();
  g.moveTo(0, -34);
  for (const [x, y] of [
    [27, 0],
    [0, 34],
    [-27, 0],
    [0, -34],
  ])
    g.quadraticCurveTo(Math.sign(x) * 6, Math.sign(y) * 6, x, y);
  g.fill();
  const map = new THREE.CanvasTexture(pic);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const glass = mesh(new THREE.PlaneGeometry(w - 0.09, h - 0.115), new THREE.MeshBasicMaterial({ map }), 0, h / 2 + 0.01, -0.0165);
  glass.rotation.y = Math.PI;
  const eye = mesh(new THREE.CircleGeometry(0.007, 12), flat('#4a5a78'), 0, h - 0.024, -0.017);
  eye.rotation.y = Math.PI;
  // A soft band of light that slides over the metal when the laptop turns.
  const shine = mesh(
    new THREE.PlaneGeometry(w - 0.06, h - 0.06),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { at: { value: -1 }, power: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 v; uniform float at, power; void main() { float d = v.x + v.y * .35 - at; gl_FragColor = vec4(vec3(1.), power * exp(-d * d * 14.)); }',
    }),
    0,
    h / 2,
    0.0165,
  );
  lid.add(
    mesh(slab(w, h, 0.012, 0.075, 0.006), [flat('#d9dade'), flat('#f4f4f7')], 0, h / 2, 0),
    mesh(silver(slab(w - 0.022, h - 0.022, 0.004, 0.066, 0.002), '#e6e7ea', '#a9acb5', w, h), tinted, 0, h / 2, 0.01),
    mesh(slab(w - 0.024, h - 0.024, 0.003, 0.065, 0.001), flat('#0d0e11'), 0, h / 2, -0.0135),
    glass,
    eye,
    shine,
    mesh(star(0.158), edge, -0.02, h * 0.49, 0.008),
    mesh(star(0.062), edge, 0.14, h * 0.66, 0.008),
    mesh(star(0.146), gold, -0.02, h * 0.49, 0.011),
    mesh(star(0.053), gold, 0.14, h * 0.66, 0.011),
  );
  const hinge = new THREE.CylinderGeometry(0.017, 0.017, W * 0.74, 12);
  hinge.rotateZ(Math.PI / 2);
  all.add(mesh(hinge, flat('#2a2b31'), 0, 0.004, D / 2 - 0.035));
  all.add(lid);
  return {
    all,
    set(open, on, turned) {
      // open: 0 shut, 1 in use
      lid.rotation.x = -Math.PI / 2 + (0.36 + Math.PI / 2) * open;
      lid.position.y = 0.012 + 0.016 * (1 - open);
      glass.material.color.setScalar(0.03 + 0.97 * on);
      shine.material.uniforms.at.value = 0.55 + turned * 1.1;
      shine.material.uniforms.power.value = Math.min(0.75, 0.3 + Math.abs(turned) * 0.5 + (1 - open) * 0.4);
    },
  };
}

// A tube with round ends.
function line(points, r, mat) {
  const o = new THREE.Group(),
    v = points.map((q) => new THREE.Vector3(...q)),
    curve = v.length === 3 ? new THREE.QuadraticBezierCurve3(...v) : new THREE.CatmullRomCurve3(v);
  o.add(mesh(new THREE.TubeGeometry(curve, 28, r, 10), mat));
  for (const e of [v[0], v.at(-1)]) o.add(mesh(new THREE.SphereGeometry(r, 12, 10), mat, ...e));
  return o;
}
function face() {
  const all = new THREE.Group(),
    black = new THREE.MeshStandardMaterial({ color: '#0c0808', roughness: 0.25 }),
    white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group(),
      open = new THREE.Group(),
      ball = mesh(new THREE.SphereGeometry(1, 32, 24), black);
    ball.scale.set(0.108, 0.15, 0.045);
    open.add(
      ball,
      mesh(new THREE.SphereGeometry(0.031, 14, 10), white, -0.032, 0.052, 0.032),
      mesh(new THREE.SphereGeometry(0.0145, 10, 8), white, 0.036, 0.012, 0.04),
    );
    const shut = line(
      [
        [-0.1, -0.03, 0],
        [0, 0.11, 0.02],
        [0.1, -0.03, 0],
      ],
      0.021,
      black,
    );
    shut.visible = false;
    e.add(open, shut);
    e.userData = { side: s, open, shut };
    all.add(e);
    return e;
  });
  const smile = line(
    [
      [-0.115, 0.03, 0],
      [0, -0.075, 0.02],
      [0.115, 0.03, 0],
    ],
    0.022,
    black,
  );
  const open = mesh(
    new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#3a0f0a', roughness: 0.6 }),
  );
  const mouth = new THREE.Group();
  mouth.add(smile, open);
  all.add(mouth);
  return { all, eyes, mouth, smile, open };
}

// Things for each course group. Every one is a small object that sits on the head, in the hand
// or on the desk, so it works in every pose. on: where it goes; hold: how far the hand moves out.
function gear() {
  const dark = metal('#2b2930', 0.6),
    gold = metal('#f3b63c', 0.42, 0.1),
    steel = metal('#c9ccd3', 0.3, 0.35),
    white = metal('#f7f6f2', 0.45),
    wood = metal('#a9652c', 0.7);
  const turned = (o, x = 0, y = 0, z = 0) => {
    o.rotation.set(x, y, z);
    return o;
  };
  const make = (...parts) => {
    const o = new THREE.Group();
    o.add(...parts);
    return o;
  };
  const glasses = make(
    ...[-1, 1].flatMap((s) => [
      turned(mesh(new THREE.TorusGeometry(0.182, 0.018, 10, 44), dark, s * 0.275, 0, -0.03), 0, s * 0.23),
      turned(
        mesh(
          new THREE.CircleGeometry(0.175, 32),
          new THREE.MeshBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0.2, depthWrite: false }),
          s * 0.275,
          0,
          -0.03,
        ),
        0,
        s * 0.23,
      ),
    ]),
    line(
      [
        [-0.1, 0.03, 0.0],
        [0, 0.065, 0.03],
        [0.1, 0.03, 0.0],
      ],
      0.017,
      dark,
    ),
  );
  const dome = new THREE.SphereGeometry(0.76, 44, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 0.78, 1.06);
  const rib = (x, r) => {
    const o = turned(mesh(new THREE.TorusGeometry(r, 0.05, 10, 40, Math.PI), white, x, 0, 0), 0, Math.PI / 2);
    o.scale.set(1.06, 0.8, 1);
    return o;
  };
  const brim = new THREE.CylinderGeometry(0.86, 0.9, 0.05, 48);
  brim.scale(1, 1, 1.12);
  const badge = turned(mesh(star(0.15), gold, 0, 0.27, 0.79), -0.42);
  const helmet = make(mesh(dome, white), rib(0, 0.765), rib(-0.27, 0.71), rib(0.27, 0.71), mesh(brim, white, 0, 0, 0.05), badge);
  const felt = metal('#b9232f', 0.95),
    puff = new THREE.SphereGeometry(0.86, 40, 24);
  puff.scale(1.08, 0.33, 1);
  const beret = make(
    mesh(new THREE.CylinderGeometry(0.6, 0.63, 0.14, 40), felt, 0, -0.08, 0),
    turned(mesh(puff, felt, -0.14, 0.13, 0), 0, 0, 0.12),
    turned(mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.15, 10), felt, -0.17, 0.46, 0), 0, 0, 0.2),
  );
  const phones = make(
    turned(mesh(new THREE.TorusGeometry(1.3, 0.055, 12, 70, Math.PI), dark, 0, 0, 0)),
    ...[-1, 1].flatMap((s) => [
      turned(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.13, 36), dark, s * 1.36, -0.05, 0), 0, 0, Math.PI / 2),
      turned(mesh(new THREE.TorusGeometry(0.24, 0.075, 12, 36), metal('#4a4650', 0.9), s * 1.27, -0.05, 0), 0, Math.PI / 2),
      turned(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 30), gold, s * 1.432, -0.05, 0), 0, 0, Math.PI / 2),
    ]),
  );
  const cone = (r, h, m, y) => mesh(new THREE.ConeGeometry(r, h, 18), m, 0, y, 0),
    rod = (r, h, m, y = 0) => mesh(new THREE.CylinderGeometry(r, r, h, 18), m, 0, y, 0);
  const pencil = make(
    rod(0.045, 0.62, metal('#0d5a4a', 0.5)),
    cone(0.045, 0.13, metal('#efcf9d', 0.8), 0.375),
    cone(0.017, 0.045, dark, 0.418),
    rod(0.047, 0.05, steel, -0.33),
    rod(0.045, 0.07, metal('#e58b8b', 0.8), -0.385),
  );
  const print = document.createElement('canvas');
  print.width = 512;
  print.height = 384;
  const q = print.getContext('2d');
  q.fillStyle = '#2b62b8';
  q.fillRect(0, 0, 512, 384);
  q.strokeStyle = '#ffffff2e';
  q.lineWidth = 2;
  for (let i = 32; i < 512; i += 32) {
    q.beginPath();
    q.moveTo(i, 0);
    q.lineTo(i, 384);
    q.moveTo(0, i);
    q.lineTo(512, i);
    q.stroke();
  }
  q.strokeStyle = '#ffffff';
  q.lineWidth = 11;
  q.lineJoin = 'round';
  q.beginPath();
  q.moveTo(110, 320);
  q.lineTo(110, 180);
  q.lineTo(256, 70);
  q.lineTo(402, 180);
  q.lineTo(402, 320);
  q.closePath();
  q.stroke();
  q.strokeRect(226, 226, 60, 94);
  q.strokeRect(146, 210, 48, 46);
  q.strokeRect(318, 210, 48, 46);
  q.strokeRect(14, 14, 484, 356);
  const inked = new THREE.CanvasTexture(print);
  inked.colorSpace = THREE.SRGBColorSpace;
  inked.anisotropy = 8;
  const paper = new THREE.PlaneGeometry(0.78, 0.585, 16, 1),
    pp = paper.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setZ(i, -0.35 * pp.getX(i) ** 2);
  const plan = make(
    mesh(paper, new THREE.MeshBasicMaterial({ map: inked, side: THREE.DoubleSide })),
    ...[-1, 1].map((x) =>
      rod(0.026, 0.585, white)
        .translateX(x * 0.39)
        .translateZ(-0.055),
    ),
  );
  const brush = make(
    rod(0.03, 0.62, wood),
    rod(0.038, 0.13, steel, 0.36),
    (() => {
      const o = mesh(new THREE.SphereGeometry(0.06, 18, 14), metal('#2f7fd0', 0.8), 0, 0.5, 0);
      o.scale.set(0.85, 1.9, 0.85);
      return o;
    })(),
  );
  const slant = (x) => {
    const g = new THREE.Shape(
      [
        [x - 0.055, -0.045],
        [x + 0.005, -0.045],
        [x + 0.055, 0.045],
        [x - 0.005, 0.045],
      ].map((q) => new THREE.Vector2(...q)),
    );
    return mesh(new THREE.ShapeGeometry(g), white, 0, 0, 0.028);
  };
  const bar = () => make(mesh(slab(0.64, 0.09, 0.025, 0.012), dark), ...[-0.22, -0.075, 0.07, 0.215].map(slant)),
    arm = bar(),
    foot = bar();
  arm.position.set(-0.03, 0.31, 0);
  arm.rotation.z = 0.24;
  foot.position.y = 0.2;
  const clap = make(
    mesh(slab(0.64, 0.4, 0.025, 0.03), dark, 0, -0.03, 0),
    arm,
    foot,
    ...[
      [0, 0.06, 0.52],
      [-0.13, -0.06, 0.26],
      [0.17, -0.06, 0.18],
    ].map(([x, y, w]) => mesh(slab(w, 0.018, 0.002, 0.005, 0.001), white, x, y, 0.028)),
  );
  const lens = new THREE.MeshBasicMaterial({ color: '#d9f0ff', transparent: true, opacity: 0.38, depthWrite: false });
  const glass = make(
    mesh(new THREE.TorusGeometry(0.25, 0.034, 12, 44), dark, 0, 0.42, 0),
    mesh(new THREE.CircleGeometry(0.24, 36), lens, 0, 0.42, 0),
    rod(0.034, 0.1, gold, 0.12),
    rod(0.046, 0.36, dark, -0.1),
    turned(mesh(new THREE.CapsuleGeometry(0.014, 0.13, 6, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' }), -0.09, 0.51, 0.01), 0, 0, -0.75),
  );
  const book = (color, w, y, a) => {
    const o = make(mesh(slab(w, 0.13, 0.46, 0.02), metal(color, 0.7)), mesh(slab(w - 0.03, 0.085, 0.47, 0.01), white, 0.03, 0, 0.005));
    o.position.y = y;
    o.rotation.y = a;
    return o;
  };
  const books = make(book('#0d5a4a', 0.66, 0.07, 0.12), book('#b9232f', 0.58, 0.225, -0.1), book('#23407c', 0.62, 0.38, 0.06));
  const round = Array.from({ length: 13 }, (_, i) => {
    const az = -1.5 + i * 0.25,
      el = 0.34 - 0.86 * Math.cos(az * 0.98) ** 0.8,
      q = skin(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    return q.at.addScaledVector(q.up, 0.17).toArray();
  });
  const cuff = line(round, 0.038, dark);
  const chest = make(
    turned(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 36), steel), Math.PI / 2),
    turned(mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.056, 36), white), Math.PI / 2),
  );
  chest.position.set(-0.02, 0.3, 0.12);
  const teal = metal('#1f8f86', 0.9),
    soft = new THREE.SphereGeometry(0.72, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  soft.scale(1.04, 0.66, 1.02);
  const hem = new THREE.TorusGeometry(0.73, 0.065, 12, 60);
  hem.rotateX(Math.PI / 2);
  hem.scale(1.03, 1, 1);
  const cross = make(mesh(slab(0.25, 0.085, 0.02, 0.018), white), mesh(slab(0.085, 0.25, 0.02, 0.018), white));
  cross.position.set(0, 0.2, 0.715);
  cross.rotation.x = -0.32;
  const nurse = make(mesh(soft, teal), mesh(hem, teal, 0, 0.02, 0), cross);
  return { glasses, helmet, beret, phones, pencil, plan, brush, clap, glass, books, cuff, chest, nurse };
}
const COURSE = {
  cs: { face: 'glasses' },
  engineering: { hat: 'helmet' },
  architecture: { ear: 'pencil', hand: 'plan' },
  art: { hat: 'beret', hand: 'brush' },
  film: { top: 'phones', hand: 'clap' },
  health: { hat: 'nurse', neck: 'cuff', hand: 'chest' },
  data: { hand: 'glass' },
  business: { desk: 'books' },
};

const WEAR = { red: '#b9232f', green: '#0d5a4a', navy: '#23407c' };
function scarf() {
  const all = new THREE.Group(),
    cloth = new THREE.MeshStandardMaterial({ color: WEAR.red, roughness: 0.95 });
  const loop = Array.from({ length: 28 }, (_, i) => {
    const az = (i / 28) * Math.PI * 2,
      el = -0.34 - 0.06 * Math.cos(az),
      q = skin(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    return q.at.addScaledVector(q.up, 0.07);
  });
  const band = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop, true), 120, 0.125, 14, true);
  const end = slab(0.26, 0.46, 0.035, 0.05),
    a = mesh(end, cloth, -0.86, -0.72, 1.0),
    b = mesh(end, cloth, -0.62, -0.72, 1.16);
  a.rotation.set(-0.1, -0.6, -0.16);
  b.rotation.set(-0.08, -0.45, 0.14);
  const knot = mesh(new THREE.SphereGeometry(0.19, 22, 16), cloth, -0.74, -0.44, 1.08);
  all.add(mesh(band, cloth), a, b, knot);
  all.position.y = 0.03;
  all.visible = false;
  return { all, cloth };
}

// How high the eyes are on the body. High enough that the festive scarves fit between the mouth
// and the laptop.
const FACE = 0.15;

export function createMascot(
  canvas,
  {
    still = matchMedia('(prefers-reduced-motion: reduce)').matches,
    shells = 36,
    sharp = 2,
    onFrame,
    onWake,
    manual = false,
    crop,
    handShells = 14,
    ground = true,
  } = {},
) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(27.5, 1, 1, 30);
  camera.position.set(0.05, 3.1, 8.5);
  camera.lookAt(0.05, 0.08, 0.2);
  scene.add(new THREE.HemisphereLight('#f4f6ff', '#a7a0a8', 2.5));
  const sun = new THREE.DirectionalLight('#fff1d8', 2.4);
  sun.position.copy(LIGHT).multiplyScalar(6);
  scene.add(sun);

  const turn = new THREE.Group(),
    head = new THREE.Group();
  scene.add(turn);
  turn.add(head);
  // A soft shadow on the ground, so it stands somewhere and a hop has height.
  const floor = mesh(
    new THREE.PlaneGeometry(3.7, 2.7),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { dark: { value: 1 } },
      vertexShader: 'varying vec2 v; void main() { v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 v; uniform float dark; void main() { gl_FragColor = vec4(.2, .1, .02, .3 * dark * pow(max(0., 1. - length(v)), 1.6)); }',
    }),
    0.05,
    -1.06,
    0.45,
  );
  floor.visible = ground;
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -1;
  scene.add(floor);
  const body = fur(BODY, ROUND, { shells, long: 0.24, density: 2.9, capShade: 0.95 });
  body.position.y = 0.03;
  head.add(body);
  const touchable = new THREE.Mesh(body.geometry.clone(), new THREE.MeshBasicMaterial());
  touchable.geometry = new THREE.BufferGeometry().setAttribute('position', body.geometry.attributes.position);
  touchable.scale.setScalar(1.08);
  touchable.visible = false;
  head.add(touchable);
  const hat = cap(),
    size_ = 0.96;
  head.add(hat.all);
  const looks = face();
  head.add(looks.all);
  const cloth = scarf();
  head.add(cloth.all);
  const mac = laptop(),
    pc = mac.all;
  pc.position.set(0.12, -0.97, 1.12);
  pc.userData.home = pc.position.clone();
  turn.add(pc);
  const low = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.13),
    spinQ = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0);
  const hands = [
    [-0.52, -0.69, 1.0],
    [0.62, -0.76, 0.7],
  ].map(([x, y, z]) => {
    const o = fur([0.265, 0.235, 0.24], 2, { shells: handShells, long: 0.05, density: 1.2 });
    o.position.set(x, y, z);
    o.userData.home = o.position.clone();
    turn.add(o);
    return o;
  });
  const furs = [body, ...hands];

  const place = (o, az, el, lift = 0) => {
    const p = skin(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    o.position.copy(p.at).addScaledVector(p.up, lift);
    o.position.y += 0.03;
    o.rotation.set(-Math.asin(p.up.y) * 0.8, Math.atan2(p.up.x, p.up.z), 0, 'YXZ');
  };
  // Course things: where each one sits, and a small spring that pops it in and out.
  const things = gear(),
    pops = new Map(),
    HAT = [0, 0.985, 0.04];
  things.helmet.position.set(0, 0.97, 0.05);
  things.helmet.rotation.set(0.12, 0, -0.05);
  things.beret.position.set(0, 0.98, 0.05);
  things.beret.rotation.set(0.14, 0, -0.06);
  things.nurse.position.set(0, 0.95, 0.05);
  things.nurse.rotation.set(0.12, 0, -0.05);
  things.phones.position.set(0, 0.02, 0.02);
  things.phones.scale.set(1, 0.98, 1);
  place(things.pencil, -0.86, 0.5, 0.13);
  things.pencil.rotateZ(-1.12);
  things.books.position.set(-1.12, -1.03, 0.92);
  things.plan.position.set(-0.16, 0.36, 0.24);
  things.plan.rotation.set(-0.12, 0.2, 0.14);
  things.brush.position.set(-0.05, 0.22, 0.16);
  things.brush.rotation.set(0.1, 0, 0.32);
  things.clap.position.set(-0.13, 0.3, 0.24);
  things.clap.rotation.set(-0.1, 0.25, 0.14);
  things.glass.position.set(-0.06, 0.2, 0.17);
  things.glass.rotation.set(-0.12, 0.2, 0.22);
  for (const c of Object.values(COURSE))
    for (const [where, name] of Object.entries(c)) {
      const inner = things[name],
        o = new THREE.Group();
      o.add(inner);
      (where === 'hand' ? hands[0] : where === 'desk' ? turn : head).add(o);
      if (where !== 'face') {
        o.position.copy(inner.position);
        inner.position.set(0, 0, 0);
      }
      pops.set(name, { o, inner, on: false, size: 0, v: 0 });
    }
  pops.set('cap', { o: hat.all, on: true, size: 1, v: 0 });
  const zs = [0, 1, 2].map(() => {
    const pic = document.createElement('canvas');
    pic.width = pic.height = 64;
    const g = pic.getContext('2d');
    g.font = '700 56px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#c4841a';
    g.fillText('z', 32, 30);
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(pic), transparent: true, depthWrite: false }));
    o.material.map.colorSpace = THREE.SRGBColorSpace;
    o.visible = false;
    o.renderOrder = 5;
    scene.add(o);
    return o;
  });

  const s = {
    mood: 'idle',
    act: null,
    actAt: 0,
    yaw: 0,
    spin: 0,
    t: 0,
    look: [0, 0],
    aim: [0, 0],
    swing: 0,
    swingV: 0,
    lastX: 0,
    blink: 2,
    tilt: [0, 0, 0],
    course: '',
    hold: 0,
    cap: 1,
    lid: 1,
    sleep: 0,
    on: 0,
    press: 0,
    happy: 0,
    at: new THREE.Vector3(0, 0, 1),
    stroke: new THREE.Vector3(),
  };
  const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  function pose(dt) {
    const t = (s.t += dt),
      talk = s.mood === 'talk',
      think = s.mood === 'think',
      asleep = s.mood === 'sleep';
    if (!s.on) s.happy = Math.max(0, s.happy - dt * 0.55);
    s.press = ease(s.press, s.on, s.on ? 12 : 4, dt);
    s.stroke.multiplyScalar(Math.exp(-5 * dt));
    if (asleep && s.happy > 0.55) {
      s.mood = 'idle';
      s.act = 'poke';
      s.actAt = t;
      s.happy = 0;
      onWake?.();
    }
    s.sleep = ease(s.sleep, asleep ? 1 : 0, 3, dt);
    const glad = s.happy > 0.42 && !asleep,
      lean = Math.min(1, s.happy) * s.press;
    s.look[0] = ease(s.look[0], asleep ? 0 : think ? 0.12 : s.aim[0], 8, dt);
    s.look[1] = ease(s.look[1], asleep ? 0.55 : think ? -0.4 : s.act === 'open' ? -0.4 : s.aim[1], 8, dt);
    let openU = 1,
      jump = 0,
      squash = 1,
      lift = 0,
      flip = 0,
      wave = 0,
      wide = 1;
    if (s.act) {
      const u = (t - s.actAt) / { toss: 1.5, hop: 0.8, wave: 1.8, open: 2.6, poke: 0.6 }[s.act];
      if (u >= 1) s.act = null;
      else if (s.act === 'toss') {
        lift = Math.sin(Math.PI * u) * 0.45;
        flip = u * u * (3 - 2 * u) * Math.PI * 2;
      } else if (s.act === 'open') openU = u;
      else if (s.act === 'hop') {
        jump = Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.25))) * 0.35;
        squash = 1 + 0.1 * Math.sin(u * Math.PI * 3) * (1 - u);
      } else if (s.act === 'poke') {
        squash = 1 - 0.09 * Math.sin(u * Math.PI * 3) * (1 - u);
        wide = 1 + 0.22 * Math.sin(Math.PI * Math.min(1, u * 1.4));
      } else wave = Math.sin((Math.PI * Math.min(1, u * 4, (1 - u) * 4)) / 2);
    }
    const slow = 1 - 0.5 * s.sleep,
      nod = think ? 0.03 : 0,
      want = [
        nod - s.look[1] * 0.1 + 0.05 * Math.sin(t * (talk ? 5 : 1.6 * slow)) + 0.05 * s.sleep,
        0.14 + s.look[0] * 0.32 + 0.06 * Math.sin(t * 0.9) * (1 - s.sleep) + s.at.x * 0.12 * lean,
        0.05 * Math.sin(t * 1.3 * slow) + (think ? -0.07 : 0) - 0.12 * s.sleep - s.at.x * 0.13 * lean,
      ];
    const d = s.direct; // a pose given from outside, for taking pictures
    s.tilt = d ? d.tilt : s.tilt.map((v, i) => ease(v, want[i], 7, dt));
    if (d) s.look = d.look;
    head.rotation.set(...s.tilt);
    head.position.y = d ? d.up : jump + 0.02 * Math.sin(t * 2 * slow) * (1 - s.sleep) - 0.03 * s.sleep;
    const breath = 1 + (0.012 + 0.012 * s.sleep) * Math.sin(t * 2 * slow) + 0.012 * lean * Math.sin(t * 24);
    head.scale.set(breath / Math.sqrt(squash), squash * (2 - breath), breath / Math.sqrt(squash));
    s.spin = ease(s.spin, s.yaw, 9, dt);
    turn.rotation.y = s.spin;
    floor.material.uniforms.dark.value = 1 - jump * 1.4;
    // Opening: it lies shut in front, the lid lifts, the screen lights, it slides into place.
    const step = (a, b) => {
      const x = Math.min(1, Math.max(0, (openU - a) / (b - a)));
      return x * x * (3 - 2 * x);
    };
    const lidOpen = step(0.12, 0.55),
      slide = 1 - step(0.55, 0.85),
      ready = step(0.75, 1);
    s.lid = ease(s.lid, asleep ? 0 : 1, 3, dt);
    mac.set(lidOpen, step(0.42, 0.55) * (0.12 + 0.88 * s.lid), Math.sin(s.spin));
    pc.position.copy(pc.userData.home);
    pc.position.z += 0.55 * slide;
    pc.position.y += 0.2 * slide;
    // The drawing shows the laptop from lower down than the cap; keep that from every side.
    pc.quaternion
      .setFromAxisAngle(UP, -s.spin)
      .multiply(low)
      .multiply(spinQ.setFromAxisAngle(UP, s.spin + 0.44));

    // The tassel is a real pendulum: it lags behind whatever the head does. At rest it lies over the round side of the head.
    const x = head.rotation.z * 1.4 + turn.rotation.y + head.rotation.y;
    const push = dt ? (x - s.lastX) / dt : 0;
    s.lastX = x;
    s.swingV += (-38 * s.swing - 3.2 * s.swingV - push * 5) * dt;
    s.swing += s.swingV * dt;
    hat.hang.rotation.set(s.swing * 0.4 - 0.3, 0, Math.max(0.3, s.swing + 0.6) + lift * 0.9);
    hat.all.position.set(HAT[0], HAT[1] + lift, HAT[2]);
    hat.all.rotation.set(0.2, -0.06 + flip, -0.13);
    s.cap = ease(s.cap, COURSE[s.course]?.top ? 0 : 1, 9, dt);
    for (const f of furs) {
      const u = f.material.uniforms;
      u.time.value = still ? 0 : t;
      u.swing.value.set(-s.swing * 0.9, -jump * 1.2, 0);
    }
    const fu = body.material.uniforms;
    fu.press.value = s.press;
    fu.touch.value.copy(s.at);
    fu.stroke.value.copy(s.stroke);
    fu.blush.value = ease(fu.blush.value, glad ? 1 : 0, 4, dt);
    fu.cap.value = s.cap;

    // Course things pop in with a little overshoot.
    const now = COURSE[s.course] || {},
      worn = new Set(Object.values(now));
    if (!now.hat && !now.top) worn.add('cap');
    for (const [name, p] of pops) {
      const to = worn.has(name) ? 1 : 0;
      if (still) {
        p.size = to;
        p.v = 0;
      } else {
        p.v += ((to - p.size) * 190 - p.v * 15) * dt;
        p.size = Math.max(0, p.size + p.v * dt);
      }
      p.o.visible = p.size > 0.02;
      p.o.scale.setScalar(Math.max(0.001, p.size) * (name === 'cap' ? size_ : 1));
    }
    s.hold = ease(s.hold, now.hand ? 1 : now.desk ? 2 : 0, 8, dt);

    s.blink -= dt;
    if (s.blink < -0.16) s.blink = 2 + Math.random() * 3;
    const lid = s.blink < 0 ? Math.max(0.08, Math.abs(s.blink + 0.08) / 0.08) : 1,
      shut = glad || s.sleep > 0.5;
    for (const e of looks.eyes) {
      place(e, e.userData.side * 0.25 + s.look[0] * 0.09, FACE + s.look[1] * 0.05, 0.068);
      const { open, shut: arc } = e.userData;
      open.visible = !shut;
      arc.visible = shut;
      arc.scale.y = asleep ? -0.8 : 1;
      open.scale.set(wide, lid * wide, 1);
    }
    place(things.glasses, s.look[0] * 0.09, FACE + 0.01 + s.look[1] * 0.05, 0.16);
    place(looks.mouth, s.look[0] * 0.075, FACE - 0.19 + s.look[1] * 0.04, 0.055);
    const says = d ? d.mouth : talk ? 0.35 + 0.65 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1)) : 0,
      gasp = s.act === 'poke';
    const speaks = d ? d.mouth > 0.12 : talk;
    looks.smile.visible = !speaks && !gasp;
    looks.open.visible = speaks || gasp;
    looks.smile.scale.setScalar(asleep ? 0.7 : 1 + 0.18 * (glad ? 1 : 0));
    looks.open.scale.set(gasp ? 0.06 : 0.09, gasp ? 0.075 : 0.05 + 0.08 * says, 0.035);
    hands.forEach((o, i) => {
      const home = o.userData.home,
        tap = d ? d.hands[i] : think ? Math.max(0, Math.sin(t * 13 + i * 2.4)) * 0.06 : 0,
        hold = i ? 0 : Math.min(1, s.hold),
        desk = i ? 0 : Math.max(0, s.hold - 1);
      o.position.copy(home);
      o.position.y += tap + jump + 0.22 * (1 - ready) + 0.2 * Math.abs(Math.sin(s.spin));
      o.position.z -= 0.12 * (1 - ready);
      if (d && !i) {
        // out to the side and forward as it goes up, or it would sink into the body
        o.position.x -= 3.6 * tap * tap;
        o.position.z += 0.8 * tap * tap;
      }
      o.position.x -= 0.4 * hold + 0.08 * desk;
      o.position.y += 0.2 * hold - 0.02 * desk + (hold && !desk ? 0.025 * Math.sin(t * 2.2) : 0);
      o.position.z += 0.05 * hold;
      o.rotation.z = hold * 0.05 * Math.sin(t * 2.2);
      if (!i && wave) {
        o.position.x += -0.72 * wave * (1 - 0.5 * hold);
        o.position.y += 0.95 * wave * (1 - 0.3 * hold);
        o.position.x += 0.14 * wave * Math.sin(t * 11);
      }
    });
    zs.forEach((z, i) => {
      const u = (t * 0.32 + i / 3) % 1;
      z.visible = (s.sleep > 0.4 && !still) || (still && asleep && i < 2);
      const w = still ? 0.35 + i * 0.35 : u;
      z.position.set(1.0 + 0.45 * w + 0.07 * Math.sin(w * 9), 0.75 + 0.95 * w, 1);
      z.scale.setScalar(0.16 + 0.2 * w);
      z.material.opacity = Math.sin(Math.PI * Math.min(1, w * 1.05)) * s.sleep;
    });
  }

  // Where on the fur a finger or pointer is. Answers false when it misses the body.
  const ray = new THREE.Raycaster(),
    spot = new THREE.Vector2(),
    was = new THREE.Vector3();
  function touch(x, y) {
    scene.updateMatrixWorld();
    ray.setFromCamera(spot.set(x, y), camera);
    const hit = ray.intersectObject(touchable)[0];
    if (!hit) return null;
    return head
      .worldToLocal(hit.point.clone())
      .setY(head.worldToLocal(hit.point.clone()).y - 0.03)
      .normalize();
  }

  let frame = 0,
    last = 0,
    seen = true;
  if (crop) camera.setViewOffset(...crop);
  function size() {
    if (manual) return;
    const w = canvas.clientWidth || 300,
      h = canvas.clientHeight || 300;
    gl.setPixelRatio(Math.min(devicePixelRatio, sharp));
    gl.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function draw(dt) {
    pose(dt);
    gl.render(scene, camera);
  }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const a = performance.now();
    draw(dt);
    onFrame?.(now, performance.now() - a);
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (manual) return;
    if (still) {
      settle();
      return;
    }
    if (seen && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function settle() {
    s.act = null;
    s.blink = 2;
    s.t = 0;
    const glad = s.happy;
    for (let i = 0; i < 40; i++) {
      pose(0.05);
      s.happy = glad;
    }
    s.t = 0;
    s.blink = 2;
    draw(0);
    s.happy = glad;
  }
  if (manual) {
    sharp = 1;
    gl.setPixelRatio(1);
    gl.setSize(canvas.width, canvas.height, false);
  }
  size();
  new ResizeObserver(() => {
    size();
    if (still) settle();
  }).observe(canvas);
  new IntersectionObserver((e) => {
    seen = e.at(-1).isIntersecting;
    update();
  }).observe(canvas);
  document.addEventListener('visibilitychange', update);

  return {
    mood(m) {
      s.mood = m;
      if (m === 'sleep') s.happy = s.on = 0;
      if (still) settle();
    },
    act(a) {
      if (still) return;
      if (a === 'poke' && s.mood === 'sleep') s.happy = 1;
      s.act = a;
      s.actAt = s.t;
    },
    look(x, y) {
      s.aim = [x, y];
      if (still) settle();
    },
    turn(to) {
      s.yaw = to;
      if (still) settle();
    },
    get yaw() {
      return s.yaw;
    },
    wear(c) {
      cloth.all.visible = !!c;
      if (c) cloth.cloth.color.set(WEAR[c] || c);
      if (still) settle();
    },
    course(c) {
      s.course = c;
      if (still) settle();
      else {
        s.act = 'hop';
        s.actAt = s.t;
      }
    },
    // x, y from -1 to 1 on the canvas. Stroking makes it happy; a light press only parts the fur.
    pet(x, y, press = 1) {
      const d = touch(x, y);
      if (!d) {
        s.on = 0;
        return false;
      }
      if (s.on) {
        was.copy(d).sub(s.at);
        s.stroke.addScaledVector(was, 7).clampLength(0, 1.4);
        s.happy = Math.min(1.25, s.happy + was.length() * 0.5);
      }
      s.at.copy(d);
      s.on = press;
      if (still) settle();
      return true;
    },
    leave() {
      s.on = 0;
      if (still) {
        s.happy = 0;
        settle();
      }
    },
    get happy() {
      return s.happy;
    },
    motion(on, hold) {
      still = !on;
      if (hold) cancelAnimationFrame(frame);
      else update();
    },
    sharpness(shellCount, ratio) {
      const layer = body.geometry.attributes.shell;
      for (let i = 0; i < shellCount; i++) layer.array[i] = i / (shellCount - 1);
      layer.needsUpdate = true;
      body.geometry.instanceCount = shellCount;
      sharp = ratio;
      size();
      if (still) settle();
    },
    /** Moves the figure by dt seconds towards a pose: { tilt, look, up, mouth, hands }. Draws nothing. */
    direct(p, dt) {
      s.direct = p;
      s.blink = 2;
      for (let i = 0; i < 4; i++) pose(dt / 4);
    },
    /** Draws the figure without its eyes: the site draws those, so that they can follow the pointer. */
    shoot() {
      for (const e of looks.eyes) e.visible = false;
      gl.render(scene, camera);
    },
    /** Draws white where fur is in front, black elsewhere. */
    shootFur() {
      const black = new THREE.MeshBasicMaterial({ color: '#000000' }),
        was = new Map();
      scene.background = black.color;
      scene.traverse((o) => {
        if (o.isMesh && !furs.includes(o)) {
          was.set(o, o.material);
          o.material = black;
        }
      });
      for (const f of furs) f.material.uniforms.plain.value = 1;
      gl.render(scene, camera);
      for (const [o, m] of was) o.material = m;
      for (const f of furs) f.material.uniforms.plain.value = 0;
      scene.background = null;
    },
    /** Where the middles of the eyes are in the picture, from 0 to 1: left x, y, right x, y. */
    eyes() {
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      return looks.eyes.flatMap((e) => {
        const v = e.getWorldPosition(new THREE.Vector3()).project(camera);
        return [(v.x + 1) / 2, (1 - v.y) / 2];
      });
    },
    step(dt, times = 1) {
      for (let i = 0; i < times; i++) pose(dt);
      draw(0);
    },
    info: () => ({ triangles: gl.info.render.triangles, calls: gl.info.render.calls }),
  };
}
