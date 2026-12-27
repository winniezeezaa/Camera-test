// ใช้ human-muscle-figure.glb: แบ่งโซนกล้ามเนื้อจากตำแหน่ง แล้วดัดตามข้อต่อ
(() => {
const FILE = 'human-muscle-figure.glb';
// ข้อต่อของโมเดลใหม่ (ท่ากางแขนเล็กน้อย)
Object.assign(REST, { hips: [0, .96, 0], chest: [0, 1.42, 0], head: [0, 1.68, 0] });
for (const [n, s] of [['L', -1], ['R', 1]]) Object.assign(REST, {
  ['sh'+n]: [.20*s, 1.40, -.02], ['el'+n]: [.32*s, 1.19, -.02], ['wr'+n]: [.45*s, 1.00, 0], ['ha'+n]: [.49*s, .87, .02],
  ['hp'+n]: [.10*s, .94, 0], ['kn'+n]: [.125*s, .50, 0], ['an'+n]: [.13*s, .12, -.02], ['to'+n]: [.14*s, .04, .13]
});
const oldRetarget = retarget;
retarget = (w, m) => { const o = oldRetarget(w, m); for (const k in o.J) o.J[k] = vadd(o.J[k], [0, .04, 0]); return o; };

const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const blend = (a, b, t) => t <= 0 ? [a, a, 0] : t >= 1 ? [b, b, 0] : [a, b, t];
const along = (p, a, b) => vdot(vsub(p, REST[a]), vnorm(vsub(REST[b], REST[a])));
const len = (a, b) => Math.hypot(...vsub(REST[b], REST[a]));
const isArm = (x, y) => y > .75 && Math.abs(x) > (y > 1.42 ? .21 : y > 1.2 ? .19 : .22);

// กระดูกที่จุดนี้ขยับตาม: [ชิ้นA, ชิ้นB, สัดส่วนของ B]
function bind(p) {
  const [x, y] = p, n = x < 0 ? 'L' : 'R';
  if (isArm(x, y)) {
    const e = along(p, 'sh'+n, 'el'+n) - len('sh'+n, 'el'+n), w = along(p, 'el'+n, 'wr'+n) - len('el'+n, 'wr'+n);
    if (w > -.03) return blend('fore'+n, 'hand'+n, step(-.03, .03, w));
    if (e > -.05) return blend('upper'+n, 'fore'+n, step(-.05, .05, e));
    return blend('torso', 'upper'+n, y > 1.25 ? step(.17, .25, Math.abs(x)) : 1);
  }
  if (y > 1.45) return blend('torso', 'head', step(1.50, 1.60, y));
  if (y > 1.0) return blend('pelvis', 'torso', step(1.0, 1.2, y));
  if (y > .72) return blend('thigh'+n, 'pelvis', step(.80, 1.02, y));
  if (y > .30) return blend('shank'+n, 'thigh'+n, step(.43, .57, y));
  return blend('foot'+n, 'shank'+n, step(.09, .19, y));
}

// ชื่อกล้ามเนื้อและกลุ่มที่จะเรืองแสง
function zone([x, y, z]) {
  const a = Math.abs(x), front = z > 0;
  if (isArm(x, y)) return y > 1.30 ? ['Deltoid'] : y > 1.17 ? [front ? 'Biceps' : 'Triceps'] : y > .98 ? ['Forearm'] : ['Hand'];
  if (y > 1.52) return ['Head_and_Neck'];
  if (!front && y < 1.07 && y > .80) return ['Gluteus', 'glutes'];
  if (y < .14) return ['Foot'];
  if (y < .50) return front ? ['Tibialis'] : ['Gastrocnemius_Calf', 'calves'];
  if (y < .98) return !front ? ['Hamstrings', 'hams'] : a < .06 && y > .65 ? ['Adductors'] : ['Quadriceps', 'quads'];
  if (front) return y > 1.26 ? ['Pectoralis'] : a < .09 ? ['Abdominis', 'core'] : ['Oblique', 'core'];
  return y < 1.20 ? ['Lower_Back', 'core'] : ['Latissimus_and_Upper_Back'];
}

const buffer = (data, b = gl.createBuffer()) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); return b; };
const identity = { R: [[1,0,0],[0,1,0],[0,0,1]], t: [0,0,0] };
let skins = [], lastPose;

function skin(T) {
  for (const s of skins) {
    const centre = [0, 0, 0];
    for (let i = 0, v = 0; i < s.P.length; i += 3, v++) {
      const [a, b, w] = s.bind[v], A = T[a], B = T[b];
      for (let r = 0; r < 3; r++) {
        const ra = A.R[r], rb = B.R[r];
        const pa = ra[0]*s.P[i] + ra[1]*s.P[i+1] + ra[2]*s.P[i+2] + A.t[r], pb = rb[0]*s.P[i] + rb[1]*s.P[i+1] + rb[2]*s.P[i+2] + B.t[r];
        const na = ra[0]*s.N[i] + ra[1]*s.N[i+1] + ra[2]*s.N[i+2], nb = rb[0]*s.N[i] + rb[1]*s.N[i+1] + rb[2]*s.N[i+2];
        s.outP[i+r] = pa + (pb - pa) * w; s.outN[i+r] = na + (nb - na) * w;
        centre[r] += s.outP[i+r];
      }
    }
    s.part.centre = centre.map(c => c / s.bind.length);
    buffer(s.outP, s.part.p); buffer(s.outN, s.part.n);
  }
}
const oldTransforms = segmentTransforms;
segmentTransforms = pose => {
  const T = oldTransforms(pose), key = pose3d || 'rest';
  if (skins.length && key !== lastPose) { lastPose = key; skin(T); }
  T.skin = identity;
  return T;
};

// ---------- กระดูกจากไฟล์ใหม่ ----------
const BONE_FILE = 'anatomical-human-skeleton.glb';
const SK = { hips: [0, .89, -.03], chest: [0, 1.42, -.03], head: [0, 1.68, -.05] };
for (const [n, s] of [['L', -1], ['R', 1]]) Object.assign(SK, {
  ['sh'+n]: [.20*s, 1.43, -.07], ['el'+n]: [.25*s, 1.14, -.08], ['wr'+n]: [.31*s, .88, -.01], ['ha'+n]: [.32*s, .72, .01],
  ['hp'+n]: [.11*s, .87, -.01], ['kn'+n]: [.11*s, .47, -.04], ['an'+n]: [.11*s, .07, -.08], ['to'+n]: [.12*s, .02, .10]
});
function boneSegment([x, y]) {
  const n = x < 0 ? 'L' : 'R', a = Math.abs(x);
  if (a > (y > 1.42 ? .21 : y > 1.2 ? .185 : .19) && y > .6 && y < 1.5) return (y > 1.14 ? 'upper' : y > .88 ? 'fore' : 'hand') + n;
  if (y > 1.50) return 'head';
  if (y > 1.05) return 'torso';
  if (y > .90 || (y > .80 && a < .085)) return 'pelvis';
  return (y > .47 ? 'thigh' : y > .08 ? 'shank' : 'foot') + n;
}
// ย้ายจุดจากท่าของโครงกระดูกไปให้ตรงข้อต่อของโมเดลกล้ามเนื้อ
function fit(seg) {
  const [a, b] = SEGMENTS[seg], from = frame(SK[a], SK[b], [1,0,0]), to = frame(REST[a], REST[b], [1,0,0]);
  const k = Math.hypot(...vsub(REST[b], REST[a])) / Math.hypot(...vsub(SK[b], SK[a]));
  const turn = v => { let o = [0,0,0]; from.forEach((axis, i) => o = vadd(o, to[i], vdot(axis, v) * (i === 1 ? k : 1))); return o; };
  return { point: p => vadd(REST[a], turn(vsub(p, SK[a]))), normal: turn };
}
async function glb(file) {
  const res = await fetch(file);
  if (!res.ok) throw new Error(file + ' ' + res.status);
  const buf = await res.arrayBuffer(), jl = new DataView(buf).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), start = 28 + jl;
  const view = i => { const v = json.bufferViews[i], o = start + (v.byteOffset || 0); return buf.slice(o, o + v.byteLength); };
  const read = i => { const a = json.accessors[i], Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    return new Type(view(a.bufferView), a.byteOffset || 0, a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]); };
  const prim = json.meshes[0].primitives[0], at = prim.attributes;
  const tex = json.textures[json.materials[0].pbrMetallicRoughness.baseColorTexture.index];
  const img = await createImageBitmap(new Blob([view(json.images[tex.source].bufferView)]));
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048;
  const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, 2048, 2048);
  return { pos: read(at.POSITION), nor: read(at.NORMAL), uv: read(at.TEXCOORD_0), idx: read(prim.indices), cv, cx };
}
async function loadBones() {
  const { pos, nor, uv, idx, cx } = await glb(BONE_FILE);
  const px = cx.getImageData(0, 0, 2048, 2048).data;
  const point = i => [pos[i*3] * .97, (pos[i*3+1] + .895) * .97, pos[i*3+2] * .97];
  const groups = {}, fits = {};
  for (let t = 0; t < idx.length; t += 3) {
    const ids = [idx[t], idx[t+1], idx[t+2]];
    if (ids.every(i => pos[i*3+1] < -.89)) continue;   // ตัดแท่นวางออก
    const pts = ids.map(point), seg = boneSegment([0,1].map(k => (pts[0][k] + pts[1][k] + pts[2][k]) / 3));
    const f = fits[seg] ||= fit(seg), g = groups[seg] ||= { P: [], N: [], C: [] };
    ids.forEach((i, j) => {
      g.P.push(...f.point(pts[j])); g.N.push(...f.normal([nor[i*3], nor[i*3+1], nor[i*3+2]]));
      const o = ((Math.min(2047, uv[i*2+1] * 2048 | 0)) * 2048 + Math.min(2047, uv[i*2] * 2048 | 0)) * 4;
      g.C.push(px[o] / 255, px[o+1] / 255, px[o+2] / 255);
    });
  }
  const NAMES = { head: 'Skull', torso: 'Ribs_and_Spine', pelvis: 'Pelvis', upper: 'Humerus', fore: 'Radius_and_Ulna', hand: 'Hand_Bones', thigh: 'Femur', shank: 'Tibia_and_Fibula', foot: 'Foot_Bones' };
  return Object.entries(groups).map(([seg, g]) => {
    const count = g.P.length / 3, centre = [0,0,0];
    g.P.forEach((v, i) => centre[i % 3] += v / count);
    return { name: NAMES[seg.replace(/[LR]$/, '')] + (/[LR]$/.test(seg) ? '_' + seg.slice(-1) : ''), segment: seg, muscle: false, group: null, count, centre,
      p: buffer(new Float32Array(g.P)), n: buffer(new Float32Array(g.N)), c: buffer(new Float32Array(g.C)) };
  });
}

// ---------- วาดลายกล้ามเนื้อด้านหลังลงบน texture (พิกัด: ระยะจากกลางลำตัว, ความสูง) ----------
const BACK_MUSCLES = [   // [องศาเส้นใย, จุดขอบ..., เป็นเอ็น]
  [90, [[0,1.17],[.035,1.08],[0,.98],[-.035,1.08]], true],
  [85, [[.006,1.17],[.055,1.15],[.06,1.01],[.006,.98]]],
  [60, [[.17,1.44],[.27,1.40],[.29,1.30],[.22,1.28],[.16,1.38]]],
  [15, [[.07,1.35],[.17,1.40],[.19,1.30],[.09,1.28]]],
  [-30, [[.004,1.53],[.06,1.47],[.17,1.43],[.07,1.35],[.004,1.18]]],
  [40, [[.012,1.17],[.07,1.34],[.19,1.29],[.14,1.15],[.07,1.07],[.012,1.04]]],
  [-50, [[.07,1.07],[.14,1.15],[.17,1.03],[.08,1.02]]],
  [-40, [[.006,1.00],[.09,1.04],[.18,.97],[.17,.86],[.09,.81],[.01,.84]]],
  [92, [[.02,.82],[.09,.81],[.12,.55],[.095,.51],[.055,.58]]],
  [86, [[.093,.81],[.17,.83],[.18,.64],[.15,.52],[.123,.55]]],
  [95, [[.065,.46],[.12,.47],[.122,.30],[.095,.27],[.07,.34]]],
  [85, [[.125,.47],[.185,.43],[.175,.32],[.145,.27],[.127,.30]]],
  [90, [[.11,.28],[.14,.28],[.14,.13],[.115,.13]], true],
  [-55, [[.20,1.36],[.28,1.34],[.36,1.20],[.31,1.18]]],
  [-60, [[.30,1.18],[.37,1.20],[.47,1.01],[.43,.99]]]
];
function backColour(x, y) {
  let angle = 90, edge = .012, tendon = false;
  for (const [deg, poly, t] of BACK_MUSCLES) {
    let inside = false, d = 9;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
      if ((ay > y) !== (by > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
      const u = clamp(((x - ax) * dx + (y - ay) * dy) / (dx*dx + dy*dy));
      d = Math.min(d, Math.hypot(x - ax - u*dx, y - ay - u*dy));
    }
    if (inside) { angle = deg; edge = d; tendon = !!t; break; }
  }
  const r = angle * Math.PI / 180, across = x * Math.sin(r) - y * Math.cos(r);
  const fibre = Math.sin(across * 850 + 2 * Math.sin(y * 40)) * .09 + Math.sin(across * 2100) * .05;
  if (tendon || x < .006) return [222, 205, 190].map(c => c * (1 + fibre));
  if (edge < .0035) return [205, 165, 155];
  const light = .68 + .42 * step(0, .028, edge) + fibre;
  return [168, 66, 68].map(c => c * light);
}
function paintBack({ pos, nor, uv, idx, cv, cx }, point) {
  const image = cx.getImageData(0, 0, 2048, 2048), px = image.data;
  for (let t = 0; t < idx.length; t += 3) {
    const ids = [idx[t], idx[t+1], idx[t+2]];
    if (ids.every(i => nor[i*3+2] > .2)) continue;
    const q = ids.map(point), a = ids.map(i => [uv[i*2] * 2048, uv[i*2+1] * 2048]);
    const det = (a[1][1]-a[2][1])*(a[0][0]-a[2][0]) + (a[2][0]-a[1][0])*(a[0][1]-a[2][1]);
    if (!det) continue;
    const xs = a.map(v => v[0]), ys = a.map(v => v[1]);
    for (let v = Math.floor(Math.min(...ys)) - 1; v <= Math.max(...ys) + 1; v++)
      for (let u = Math.floor(Math.min(...xs)) - 1; u <= Math.max(...xs) + 1; u++) {
        const l0 = ((a[1][1]-a[2][1])*(u+.5-a[2][0]) + (a[2][0]-a[1][0])*(v+.5-a[2][1])) / det;
        const l1 = ((a[2][1]-a[0][1])*(u+.5-a[2][0]) + (a[0][0]-a[2][0])*(v+.5-a[2][1])) / det, l = [l0, l1, 1 - l0 - l1];
        if (Math.min(...l) < -.08 || u < 0 || v < 0 || u > 2047 || v > 2047) continue;
        const mix3 = k => l[0]*q[0][k] + l[1]*q[1][k] + l[2]*q[2][k];
        const x = Math.abs(mix3(0)), y = mix3(1), nz = l[0]*nor[ids[0]*3+2] + l[1]*nor[ids[1]*3+2] + l[2]*nor[ids[2]*3+2];
        if (y > 1.54 || y < .12 || (x > .24 && y < .99)) continue;   // เว้นหัว มือ เท้า
        const w = step(-.15, .45, -nz);
        if (!w) continue;
        const colour = backColour(x, y), o = (v * 2048 + u) * 4;
        for (let k = 0; k < 3; k++) px[o+k] += (colour[k] - px[o+k]) * w;
      }
  }
  cx.putImageData(image, 0, 0);
}

// shader ใหม่: ใช้ภาพ texture จริง แล้วย้อมสีเฉพาะมัดที่ทำงาน (c.z < 0 = ผิวที่มีลาย)
setupShader = () => {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, `
    attribute vec3 p, n, c; uniform mat4 m; uniform mat3 nm; varying vec3 vn, vc;
    void main() { vn = nm * n; vc = c; gl_Position = m * vec4(p, 1.0); }`], [gl.FRAGMENT_SHADER, `
    precision mediump float; varying vec3 vn, vc; uniform sampler2D map; uniform vec3 tint; uniform float alpha, glow, idPass;
    void main() {
      if (idPass > 0.5) { gl_FragColor = vec4(tint, 1.0); return; }
      vec3 N = normalize(vn); if (N.z < 0.0) N = -N;
      float light = 0.45 + 0.65 * max(dot(N, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
      vec3 base = vc;
      if (vc.z < -0.5) {
        base = texture2D(map, vc.xy).rgb;
        if (distance(tint, vec3(0.56, 0.2, 0.22)) > 0.02 && tint != vec3(0.0))
          base = mix(base, tint * (0.5 + dot(base, vec3(0.3, 0.6, 0.1))), 0.7);
      }
      gl_FragColor = vec4((base * (light + glow * 0.6)) * alpha, alpha);
    }`]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  for (const a of ['p', 'n', 'c']) { loc[a] = gl.getAttribLocation(prog, a); gl.enableVertexAttribArray(loc[a]); }
  for (const u of ['m', 'nm', 'tint', 'mixTint', 'alpha', 'glow', 'idPass']) loc[u] = gl.getUniformLocation(prog, u);
};

async function load() {
  if (!gl) return;
  try {
    const data = await glb(FILE), { pos, nor, uv, idx, cv } = data;
    const point = i => [pos[i*3] * .95, (pos[i*3+1] + .94) * .95, pos[i*3+2] * .95];
    paintBack(data, point);
    const groups = {};
    for (let t = 0; t < idx.length; t += 3) {
      const ids = [idx[t], idx[t+1], idx[t+2]], pts = ids.map(point);
      const mid = [0, 1, 2].map(k => (pts[0][k] + pts[1][k] + pts[2][k]) / 3);
      const [label, group = null] = zone(mid), name = label + (mid[0] < 0 ? '_L' : '_R');
      const g = groups[name] ||= { name, group, P: [], N: [], C: [], bind: [] };
      ids.forEach((i, j) => {
        g.P.push(...pts[j]); g.N.push(nor[i*3], nor[i*3+1], nor[i*3+2]); g.C.push(uv[i*2], uv[i*2+1], -1); g.bind.push(bind(pts[j]));
      });
    }
    setupShader();
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cv);
    gl.generateMipmap(gl.TEXTURE_2D);
    skins = Object.values(groups).map(g => {
      const P = new Float32Array(g.P), N = new Float32Array(g.N);
      const part = { name: g.name, group: g.group, segment: 'skin', muscle: true, count: g.bind.length, centre: [0, 0, 0],
        p: buffer(P), n: buffer(N), c: buffer(new Float32Array(g.C)) };
      return { part, P, N, bind: g.bind, outP: P.slice(), outN: N.slice() };
    });
    lastPose = null;
    parts = [...await loadBones(), ...skins.map(s => s.part)];
  } catch (e) { console.error(e); modelError = 'Cannot load ' + FILE; }
}
load();

// ---------- ปุ่มกดแล้วเห็นผล + เสียง ----------
document.head.insertAdjacentHTML('beforeend', `<style>
  button { transition:transform .08s, filter .08s; touch-action:manipulation; -webkit-tap-highlight-color:transparent; }
  button.pressed { transform:scale(.9); filter:brightness(1.6); }
  #voice:not(.active) { background:#3b1420; border-color:#ef4444; }
</style>`);
document.querySelectorAll('button').forEach(b => {
  b.addEventListener('pointerdown', () => b.classList.add('pressed'));
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, () => setTimeout(() => b.classList.remove('pressed'), 120));
});
// iPhone ยอมให้พูดเมื่อมีการพูดครั้งแรกจากการกดปุ่มเท่านั้น
$('voice').addEventListener('click', () => {
  const on = $('voice').classList.contains('active'), text = on ? '🔊 เปิดเสียงแล้ว' : '🔇 ปิดเสียงแล้ว';
  if (on) speak('Voice on');
  show('msg', text);
  setTimeout(() => { if ($('msg').textContent === text) show('msg', ''); }, 2000);
});
$('demo').addEventListener('click', () => { if (demoOn) speak('Demo mode'); });
$('start').addEventListener('click', () => speak('Starting camera'));
})();
