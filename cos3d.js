// 3 boyutlu kozmetik seçimi ve dönen önizleme (oyundaki modelle aynı veriyi kullanır)
(async () => {
  const { models, selected } = await gaks.cos3dList();
  const cv = document.getElementById('c3d'), g = cv.getContext('2d'), list = document.getElementById('l3d');
  let yaw = 0.6, drag = null, t = 0;
  cv.onpointerdown = e => { drag = e.clientX; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (drag !== null) { yaw += (e.clientX - drag) * .012; drag = e.clientX; } };
  cv.onpointerup = () => drag = null;
  const buttons = () => list.replaceChildren(...models.map(m => {
    const b = document.createElement('button');
    b.className = 'btn sm' + (selected[m.slot] === m.id ? ' pri' : '');
    b.textContent = m.name;
    b.onclick = async () => {
      if (selected[m.slot] === m.id) delete selected[m.slot]; else selected[m.slot] = m.id;
      await gaks.cos3dSet(selected); buttons();
    };
    return b;
  }));
  buttons();
  // Oyuncu gövdesi: [x,y,z,w,h,d,renk]
  const body = [[-4,-8,-4,8,8,8,'c99b7a'],[-4,0,-2,8,12,4,'3b8ea5'],[-8,0,-2,4,12,4,'c99b7a'],[4,0,-2,4,12,4,'c99b7a'],[-4,12,-2,4,12,4,'3c3a78'],[0,12,-2,4,12,4,'34326a']];
  const FACES = [[0,1,3,2,.8],[4,6,7,5,.8],[0,2,6,4,.65],[1,5,7,3,.65],[0,4,5,1,1],[2,3,7,6,.5]];
  function add(out, box, tf) {
    const [x,y,z,w,h,d,c] = box, p = [];
    for (let i = 0; i < 8; i++) {
      let v = [x + (i & 1 ? w : 0), y + (i & 2 ? h : 0), z + (i & 4 ? d : 0)];
      if (tf) v = tf(v);
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const X = v[0] * cs + v[2] * sn, Z = -v[0] * sn + v[2] * cs;
      p.push([cv.width / 2 + X * 8, 160 + v[1] * 8 + Z * 1.2, Z]);
    }
    const n = parseInt(c, 16);
    for (const [a, b, e, f, s] of FACES) {
      const q = [p[a], p[b], p[e], p[f]];
      out.push({ q, z: q.reduce((r, v) => r + v[2], 0) / 4, c: `rgb(${(n >> 16) * s},${(n >> 8 & 255) * s},${(n & 255) * s})` });
    }
  }
  function frame() {
    requestAnimationFrame(frame);
    if (!cv.offsetParent) return;
    t += .04;
    const faces = [];
    body.forEach(b => add(faces, b));
    for (const m of models) {
      if (selected[m.slot] !== m.id) continue;
      if (m.slot === 'hat') { m.boxes.forEach(b => add(faces, b)); continue; }
      const a = (30 + Math.sin(t * 2) * 14) * Math.PI / 180;
      for (const side of [1, -1]) m.boxes.forEach(b => add(faces, b, ([x, y, z]) =>
        [side * (1 + x * Math.cos(a) - z * Math.sin(a)), y + 3, 2.3 + x * Math.sin(a) + z * Math.cos(a)]));
    }
    g.clearRect(0, 0, cv.width, cv.height);
    faces.sort((a, b) => a.z - b.z); // büyük z kameraya yakın
    for (const f of faces) {
      g.beginPath(); f.q.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); g.closePath();
      g.fillStyle = g.strokeStyle = f.c; g.fill(); g.stroke();
    }
  }
  frame();
})();
