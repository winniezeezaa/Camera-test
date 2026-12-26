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

// กระดูกแบบง่าย สร้างจากข้อต่อ (ใช้กับปุ่ม Bones)
function bones() {
  const make = (name, segment, draw) => {
    const o = { P: [], N: [], C: [] }; draw(o);
    const count = o.P.length / 3, centre = [0, 0, 0];
    o.P.forEach((v, i) => centre[i % 3] += v / count);
    return { name, segment, muscle: false, group: null, count, centre, p: buffer(new Float32Array(o.P)), n: buffer(new Float32Array(o.N)), c: buffer(new Float32Array(o.C)) };
  };
  const list = [
    make('Skull', 'head', o => ball(o, [0, 1.69, .01], .07, .09, .085)),
    make('Spine', 'torso', o => longBone(o, [0, .98, -.05], [0, 1.55, -.04], .018)),
    make('Ribcage', 'torso', o => { for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const y = 1.40 - i * .045;
      for (let k = 0; k < 6; k++) { const q = t => [s * .12 * Math.sin(t * 2.9), y - .04 * t, -.075 * Math.cos(t * 2.9)]; longBone(o, q(k / 6), q((k + 1) / 6), .005); }
    } }),
    make('Pelvis', 'pelvis', o => { for (const s of [-1, 1]) ball(o, [s * .07, .99, -.02], .065, .06, .03); })
  ];
  for (const n of ['L', 'R']) for (const [name, seg, a, b, r] of [['Humerus','upper','sh','el',.017], ['Radius_and_Ulna','fore','el','wr',.012],
    ['Hand_Bones','hand','wr','ha',.012], ['Femur','thigh','hp','kn',.024], ['Tibia','shank','kn','an',.021], ['Foot_Bones','foot','an','to',.018]])
    list.push(make(name + '_' + n, seg + n, o => longBone(o, REST[a+n], REST[b+n], r)));
  return list;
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
    const res = await fetch(FILE);
    if (!res.ok) throw new Error(res.status);
    const buf = await res.arrayBuffer(), jl = new DataView(buf).getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), start = 28 + jl;
    const view = i => { const v = json.bufferViews[i]; return buf.slice(start + (v.byteOffset || 0), start + (v.byteOffset || 0) + v.byteLength); };
    const read = i => { const a = json.accessors[i], Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
      return new Type(view(a.bufferView), a.byteOffset || 0, a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]); };
    const prim = json.meshes[0].primitives[0], at = prim.attributes;
    const pos = read(at.POSITION), nor = read(at.NORMAL), uv = read(at.TEXCOORD_0), idx = read(prim.indices);
    // อ่านลวดลายจากภาพ texture มาเป็นเฉดของแต่ละจุด
    const tex = json.textures[json.materials[0].pbrMetallicRoughness.baseColorTexture.index];
    const img = await createImageBitmap(new Blob([view(json.images[tex.source].bufferView)]));
    const cv = document.createElement('canvas'); cv.width = cv.height = 2048;
    cv.getContext('2d').drawImage(img, 0, 0, 2048, 2048);
    const point = i => [pos[i*3] * .95, (pos[i*3+1] + .94) * .95, pos[i*3+2] * .95];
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
    parts = [...bones(), ...skins.map(s => s.part)];
  } catch (e) { console.error(e); modelError = 'Cannot load ' + FILE; }
}
load();
})();
