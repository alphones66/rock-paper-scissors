/* 剪刀石頭布的 3D 手（three.js）。
   畫布蓋在兩張卡片上面（不擋手指），手的位置跟著卡片走；1 單位＝1 px。
   手勢看卡片的 data-h，輸、贏、提示、搖拳看卡片的 class，所以遊戲的規則和流程都不用改。 */
import * as T from './three-0.160.module.min.js';

const PI = Math.PI, clamp = k => Math.max(0, Math.min(1, k)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k);
/* 每種手勢：四根手指（食、中、無名、小）彎多少、張開多少，拇指的兩段走到哪裡 */
const POSE = {
  rock:     { curl: [1, 1, 1, 1],       fan: 0, th: [[.5, .02, .5], [.04, .1, .68]] },
  scissors: { curl: [0, 0, 1, 1],       fan: 1, th: [[.42, .0, .46], [-.14, .06, .66]] },
  paper:    { curl: [.03, 0, .03, .05], fan: .45, th: [[.8, .02, .1], [1.0, .36, .12]] },
};
const FX = [.375, .125, -.125, -.365], FL = [.94, 1.06, .98, .78], FANZ = [-.2, .17, .06, .3], SPLAY = [-.22, -.05, .1, .27];
const SEG = [.36, .28, .22], R = .128, BEND = [1.55, 1.75, .95];
const UP = new T.Vector3(0, 1, 0);

function makeHand(sleeve, flip) {
  const root = new T.Group(), g = new T.Group(); root.add(g); g.scale.x = flip ? -1 : 1;
  const skin = new T.MeshStandardMaterial({ color: '#ffcda6', roughness: .62 }), cloth = new T.MeshStandardMaterial({ color: sleeve, roughness: .8 }), cuff = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .8 });
  const put = (geo, m, x, y, z, p = g) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  /* 手掌：圓角的厚板子＋拇指根部的肉、手腕、袖子 */
  const s = new T.Shape(), w = .4, h = .4; s.moveTo(-.2, -h - .1); s.lineTo(.2, -h - .1); s.bezierCurveTo(w + .02, -h, w + .05, -.1, w, h - .06); s.quadraticCurveTo(w, h, w - .1, h); s.quadraticCurveTo(0, h + .06, -w + .1, h); s.quadraticCurveTo(-w, h, -w, h - .06); s.bezierCurveTo(-w - .05, -.1, -w - .02, -h, -.2, -h - .1);
  const pg = new T.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelThickness: .12, bevelSize: .11, bevelSegments: 6, curveSegments: 10 }); pg.translate(0, 0, -.05); put(pg, skin, 0, 0, 0);
  put(new T.SphereGeometry(.25, 20, 14), skin, .27, -.22, .08).scale.set(1, 1.25, .75); put(new T.SphereGeometry(.2, 18, 12), skin, -.3, -.24, .07).scale.set(.9, 1.4, .7);
  put(new T.CylinderGeometry(.29, .31, .5, 24), skin, 0, -.68, 0).scale.z = .8;
  put(new T.CylinderGeometry(.43, .5, .62, 28), cloth, 0, -1.2, 0).scale.z = .85; const c = put(new T.TorusGeometry(.4, .085, 12, 30), cuff, 0, -.9, 0); c.rotation.x = PI / 2; c.scale.y = .85;
  const caps = {}, cap = l => caps[l] || (caps[l] = new T.CapsuleGeometry(R, l, 6, 16));
  const fingers = FX.map((x, i) => { let p = new T.Group(); p.position.set(x, .43, .02); g.add(p); const base = p, js = [p]; SEG.forEach((l, k) => { const L = +(l * FL[i]).toFixed(3); put(cap(L), skin, 0, L / 2, 0, p); if (k < 2) { const q = new T.Group(); q.position.y = L; p.add(q); p = q; js.push(q); } }); return { base, js, c: 1, }; });
  /* 拇指：圓柱＋三顆圓球當關節，怎麼彎都接得起來 */
  const RT = R * 1.12, bone = () => put(new T.CylinderGeometry(RT, RT, 1, 18, 1, true), skin, 0, 0, 0), joint = r => put(new T.SphereGeometry(r, 18, 14), skin, 0, 0, 0), t1 = bone(), t2 = bone(), j0 = joint(RT * 1.15), j1 = joint(RT), j2 = joint(RT), A = new T.Vector3(.4, -.24, .1), B = new T.Vector3(.5, .02, .5), C = new T.Vector3(.04, .1, .68), D = new T.Vector3();
  const link = (m, a, b) => { D.subVectors(b, a); const l = D.length(); m.position.addVectors(a, b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP, D.normalize()); m.scale.y = l; };
  const st = { fan: 0, key: 'rock' };
  /* k：靠近目標手勢的比例；droop：輸了手指軟軟的；snip：剪刀開合；wrap：布包起來 */
  function pose(key, k, droop, snip, wrap) {
    const P = POSE[key]; st.fan = mix(st.fan, P.fan, k);
    fingers.forEach((f, i) => {
      const goal = Math.max(P.curl[i], P.curl[i] < .5 ? Math.max(droop * .2, wrap * .5) : 0); f.c = mix(f.c, goal, k); f.js.forEach((j, n) => { j.rotation.x = BEND[n] * f.c; });
      const sp = key === 'scissors' ? FANZ[i] * (i < 2 ? snip : 0) : SPLAY[i]; f.base.rotation.z = mix(f.base.rotation.z, sp * (key === 'rock' ? 0 : key === 'paper' ? 1 : 1), k) ;
    });
    B.lerp(D.fromArray(P.th[0]), k); C.lerp(D.fromArray(P.th[1]), k); if (wrap) C.z = Math.max(C.z, wrap * .45); link(t1, A, B); link(t2, B, C); j0.position.copy(A); j1.position.copy(B); j2.position.copy(C);
  }
  pose('rock', 1, 0, 1, 0);
  return { root, g, skin, cloth, pose, x: 0, y: 0, u: 60, lose: 0, win: 0, vis: 0, key: null };
}
/* 贏的手怎麼動：[時間, 往對方走多少, 停在前面多遠, 高度, 往前, 傾斜] */
const KEYS = {
  rock:     [[0, 0, 0, 0, 0, 0], [.24, -.05, 0, .75, .4, .45], [.38, 1, .75, .62, .9, -.55], [.46, 1, .9, .85, .9, -.35], [.56, 1, .75, .55, .9, -.55], [.66, 1, .8, .6, .9, -.5], [1, 0, 0, 0, 0, 0]],
  scissors: [[0, 0, 0, 0, 0, 0], [.28, 1, 2.0, .35, .9, -1.35], [.7, 1, 1.55, .35, .9, -1.35], [1, 0, 0, 0, 0, 0]],
  paper:    [[0, 0, 0, 0, 0, 0], [.28, 1, 0, 1, 1.2, -.3], [.42, 1, 0, .1, 1.1, 0], [.74, 1, 0, .1, 1.1, 0], [1, 0, 0, 0, 0, 0]],
};
const HIT = { rock: .38, scissors: .34, paper: .42 };
function track(ks, t) { let i = 1; while (i < ks.length - 1 && ks[i][0] < t) i++; const a = ks[i - 1], b = ks[i], k = ease(clamp((t - a[0]) / (b[0] - a[0]))); return a.map((v, n) => mix(v, b[n], k)); }

export function create(canvas) {
  const rd = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 10, 6000);
  scene.add(new T.HemisphereLight('#ffffff', '#e7c9b2', 1.9));
  const sun = new T.DirectionalLight('#fff3df', 2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024); sun.shadow.bias = -.002; scene.add(sun, sun.target);
  const H = [makeHand('#3f8fe0', false), makeHand('#f08a3c', true)]; H.forEach(h => scene.add(h.root));
  const bitG = [new T.OctahedronGeometry(1), new T.BoxGeometry(1.6, 1.6, .15)], bits = Array.from({ length: 16 }, (_, i) => { const m = new T.Mesh(bitG[0], new T.MeshBasicMaterial({ color: '#ffc62e' })); m.visible = false; m.userData.a = i / 16 * PI * 2 + (i % 3) * .2; scene.add(m); return m; });
  let box = null, els = [], on = false, raf = 0, last = 0, clock = 0, cl = null, beat = 0, fresh = true;

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return null;
    const p = Math.min(2, window.devicePixelRatio || 1), s = rd.getSize(new T.Vector2()); if (rd.getPixelRatio() !== p) rd.setPixelRatio(p); if (s.x !== w || s.y !== h) rd.setSize(w, h, false);
    cam.aspect = w / h; cam.position.set(0, 0, h / 2 / Math.tan(13 * PI / 180)); cam.updateProjectionMatrix();
    const c = sun.shadow.camera; if (c.right !== w / 2) { Object.assign(c, { left: -w / 2, right: w / 2, top: h / 2 + 40, bottom: -h / 2 - 40, near: 1, far: 3000 }); c.updateProjectionMatrix(); } sun.position.set(-w * .12, h * .5, 900); return [w, h];
  }
  function draw(dt) {
    if (!box || !box.isConnected || !size()) return; clock += dt; const r = canvas.getBoundingClientRect(); if (!r.width) return;
    let t = -1; if (cl) { cl.t += dt / cl.dur; t = cl.t; if (t >= 1) { const d = cl; cl = null; t = -1; d.done(); } }
    els.forEach((el, i) => {
      const h = H[i], b = el.getBoundingClientRect(), key = el.dataset.h, lab = el.classList.contains('lhand'), s = el.offsetWidth;
      h.root.visible = !!key && b.width > 0; if (!h.root.visible) { h.key = null; h.vis = 0; return; }
      h.x = b.left + b.width / 2 - r.left - r.width / 2; h.y = r.top + r.height / 2 - b.top - b.height / 2 + (lab ? s * .1 : 0); h.u = s * .3;
      if (h.key === null || fresh) { h.lose = h.win = 0; } h.key = key; h.vis = mix(h.vis, 1, 1 - Math.exp(-dt * 12));
    });
    fresh = false;
    const shaking = els.some(e => e.classList.contains('shaking')); beat = shaking ? beat + dt : 0;
    els.forEach((el, i) => {
      const h = H[i]; if (!h.root.visible) return; const cls = el.classList, k = 1 - Math.exp(-dt * 16), dir = i ? -1 : 1, o = H[1 - i];
      let x = h.x, y = h.y, z = 0, rz = 0, rx = 0, wrap = 0, snip = 1, droopTo = cls.contains('lose') ? 1 : 0, u = h.u;
      if (t >= 0 && cl) {
        if (cl.tie) { const q = Math.sin(clamp(t) * PI); x += (o.x - h.x) * .5 * q - dir * u * .62 * q; rz = -dir * .35 * q; }
        else if (cl.w === i) {
          const q = track(KEYS[h.key], t); x += (o.x - h.x) * q[1] - dir * u * q[2]; y += u * q[3]; z += u * q[4]; rz = dir * q[5];
          if (h.key === 'scissors') snip = t > .26 && t < .74 ? .55 + .6 * Math.cos(clock * 17) : 1; if (h.key === 'paper') wrap = clamp((t - .36) / .1) * clamp((.8 - t) / .1);
        } else { droopTo = t > HIT[H[cl.w].key] ? 1 : 0; if (droopTo && t < HIT[H[cl.w].key] + .3) { x += Math.sin(clock * 42) * u * .06; } }
      }
      h.lose = mix(h.lose, droopTo, 1 - Math.exp(-dt * 9)); h.win = mix(h.win, cls.contains('win') && t < 0 ? 1 : 0, k);
      if (shaking) { const q = Math.abs(Math.sin(beat * PI / .65)); y += u * .55 * q; rx = -.35 * q; }
      if (cls.contains('hint')) { const q = Math.abs(Math.sin(clock * 3.6)); y += u * .18 * q; u *= 1 + .06 * q; }
      if (h.win) y += Math.abs(Math.sin(clock * 4)) * u * .12 * h.win;
      h.pose(h.key, k, h.lose, snip, wrap);
      h.root.position.set(x, y - u * .12 * h.lose, z); h.root.rotation.set(rx + .06, dir * .22 + Math.sin(clock * 1.3 + i) * .16 * (t < 0 ? 1 : .2), rz + dir * .22 * h.lose); h.root.scale.setScalar(u * h.vis * (1 + .07 * h.win) * (1 - .2 * h.lose));
      h.skin.color.set('#ffcda6').lerp(GREY, h.lose * .4);
      /* 打中的時候，星星（或剪下來的小紙片）飛出來 */
      if (t >= 0 && cl && !cl.tie && cl.w !== i) {
        const wk = H[cl.w].key, q = (t - HIT[wk]) / .34, paper = wk === 'scissors'; bits.forEach((m, n) => {
          m.visible = q > 0 && q < 1; if (!m.visible) return; m.geometry = bitG[paper ? 1 : 0]; m.material.color.set(paper ? '#ffffff' : n % 2 ? '#ffc62e' : '#ff8f4a');
          const a = m.userData.a, d = u * (.5 + 1.5 * Math.sqrt(q)) * (n % 2 ? 1 : .75); m.position.set(h.x + Math.cos(a) * d, h.y + u * .4 + Math.sin(a) * d - (paper ? q * q * u : 0), u * 1.6); m.rotation.set(clock * 5 + n, clock * 4, n); m.scale.setScalar(u * .11 * (1 - q * .7));
        });
      }
    });
    if (t < 0 || (cl && cl.tie)) bits.forEach(m => { m.visible = false; });
    rd.render(scene, cam);
  }
  const GREY = new T.Color('#9a9a9a');
  function loop(now) { if (!on) return; raf = requestAnimationFrame(loop); const dt = last ? Math.min(.25, (now - last) / 1000) : .016; last = now; if (!document.hidden) draw(dt); }
  function drop() { if (cl) { const d = cl; cl = null; clearTimeout(d.id); d.done(); } }
  return {
    /* 換到這一頁的兩張卡片上 */
    bind(b, a, c) { drop(); box = b; els = [a, c]; b.appendChild(canvas); fresh = true; if (!on) { on = true; last = 0; raf = requestAnimationFrame(loop); } },
    stop() { drop(); on = false; cancelAnimationFrame(raf); },
    /* 第 w 隻手贏：石頭敲、剪刀剪、布包；w=-1 是平手，碰一下。回傳：演到「打中」的時候 */
    clash(w) {
      drop(); const tie = w < 0, dur = tie ? .9 : 1.9, me = { w, tie, dur, t: 0 };
      const hit = tie ? .5 : HIT[els[w].dataset.h] || .4; cl = me;
      return new Promise(ok => { me.done = () => { clearTimeout(me.id); ok(); }; me.id = setTimeout(ok, dur * hit * 1000 + 60); });   // 畫面卡住也會往下走
    },
    cancel: drop,
    /* 按鈕上的小圖：拍一張 3D 手的照片 */
    snap(key, px = 300) {
      const s2 = new T.Scene(), h = makeHand('#3f8fe0', false), c2 = new T.PerspectiveCamera(26, 1, .1, 50); s2.add(new T.HemisphereLight('#ffffff', '#e7c9b2', 1.9)); const l = new T.DirectionalLight('#fff3df', 2); l.position.set(-1.5, 4, 7); l.castShadow = true; Object.assign(l.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 }); l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.002; s2.add(l, h.root);
      h.pose(key, 1, 0, 1, 0); h.root.rotation.set(.06, .25, 0); h.root.position.y = key === 'rock' ? .32 : .02; c2.position.z = key === 'rock' ? 5.4 : 6.6;
      const p = rd.getPixelRatio(), s = rd.getSize(new T.Vector2()); rd.setPixelRatio(1); rd.setSize(px, px, false); rd.render(s2, c2); const u = canvas.toDataURL('image/png'); rd.setPixelRatio(p); rd.setSize(s.x, s.y, false);
      l.shadow.dispose(); s2.traverse(o => { if (o.geometry) o.geometry.dispose(); }); return u;
    },
    draw, get t() { return cl ? cl.t : -1; },
  };
}
