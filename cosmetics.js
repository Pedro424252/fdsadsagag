// Yerel kozmetikler: oyunun kendi dokularını yeniden renklendirip bir kaynak paketi (resource pack) üretir.
// Paket sadece bu bilgisayardaki oyunda geçerlidir; başka oyuncular görmez.
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { PNG } = require('pngjs');

const PALS = {
  crimson: { name: 'Kızıl', hue: 355, sat: 0.75, vmul: 1.0, rgb: [236, 40, 60] },
  ocean: { name: 'Okyanus', hue: 208, sat: 0.75, vmul: 1.0, rgb: [50, 130, 235] },
  emerald: { name: 'Zümrüt', hue: 140, sat: 0.7, vmul: 1.0, rgb: [40, 190, 100] },
  violet: { name: 'Menekşe', hue: 272, sat: 0.7, vmul: 1.0, rgb: [150, 80, 235] },
  amber: { name: 'Kehribar', hue: 34, sat: 0.85, vmul: 1.05, rgb: [245, 160, 30] },
  frost: { name: 'Buz', hue: 198, sat: 0.22, vmul: 1.2, rgb: [190, 230, 250] }
};
const TYPES = { glint: 'Büyü Parlaması', elytra: 'Elytra', armor: 'Elmas Zırh' };
const RX = {
  glint: /^assets\/minecraft\/textures\/misc\/enchanted.*glint.*\.png$/i,
  elytra: /^assets\/minecraft\/textures\/entity\/(?:equipment\/wings\/)?elytra\.png$/i,
  armor: /^assets\/minecraft\/textures\/(?:models\/armor\/diamond_layer_[12]|entity\/equipment\/humanoid(?:_leggings)?\/diamond)\.png$/i
};
const PACK_NAME = 'GaksMC-Cosmetics';

function catalog() {
  const items = [];
  for (const [pk, p] of Object.entries(PALS)) {
    items.push({ id: `pack_${pk}`, kind: 'pack', type: 'pack', name: `${p.name} Paketi`, count: Object.keys(TYPES).length, pal: pk });
  }
  for (const t of Object.keys(TYPES)) {
    for (const [pk, p] of Object.entries(PALS)) {
      items.push({ id: `${t}_${pk}`, kind: 'item', type: t, name: `${p.name} ${TYPES[t]}`, count: 1, pal: pk });
    }
  }
  return items;
}

// Takılı kimliklerden "tür -> palet" haritası (aynı türde sonuncusu geçerli)
function wanted(ids) {
  const want = {};
  for (const id of ids || []) {
    const [t, pk] = id.split('_');
    if (!PALS[pk]) continue;
    if (t === 'pack') for (const ty of Object.keys(TYPES)) want[ty] = pk;
    else if (TYPES[t]) want[t] = pk;
  }
  return want;
}

function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx ? d / mx : 0, mx];
}
function hsv2rgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

// Oyun parlama dokusunu mor (0.5,0.25,0.8) ile çarpar; hedef rengi elde etmek için dokuyu ters orantıyla boyarız
const GLINT_TINT = [0.502, 0.251, 0.8];
function recolor(buf, type, p) {
  const png = PNG.sync.read(buf), d = png.data;
  const k = p.rgb.map((x, i) => x / 255 / GLINT_TINT[i]);
  const km = Math.max(...k), K = k.map(x => x / km);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (type === 'glint') {
      const L = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      d[i] = Math.min(255, L * K[0] * 255 * 1.25);
      d[i + 1] = Math.min(255, L * K[1] * 255 * 1.25);
      d[i + 2] = Math.min(255, L * K[2] * 255 * 1.25);
    } else {
      let [h, s, v] = rgb2hsv(d[i], d[i + 1], d[i + 2]);
      h = p.hue; s = Math.min(1, Math.max(s * 0.8, p.sat)); v = Math.min(1, v * p.vmul);
      const [r, g, b] = hsv2rgb(h, s, v);
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
  }
  return PNG.sync.write(png);
}

function setPackEnabled(gameDir, on) {
  const f = path.join(gameDir, 'options.txt');
  const name = 'file/' + PACK_NAME;
  let txt = ''; try { txt = fs.readFileSync(f, 'utf8'); } catch {}
  const re = /^resourcePacks:(.*)$/m;
  const mm = re.exec(txt);
  let arr = ['vanilla'];
  if (mm) { try { arr = JSON.parse(mm[1]); } catch {} }
  const had = arr.includes(name);
  arr = arr.filter(x => x !== name);
  if (on) arr.push(name);
  if (!on && !had) return;
  const line = 'resourcePacks:' + JSON.stringify(arr);
  txt = mm ? txt.replace(re, () => line) : (txt ? txt.replace(/\s*$/, '\n') : '') + line + '\n';
  fs.mkdirSync(gameDir, { recursive: true });
  fs.writeFileSync(f, txt);
}

// ids: takılı kozmetikler, jars: aday istemci jar yolları, gameDir: oyun klasörü, icon: pack.png kaynağı
function applyCosmetics({ ids, jars, gameDir, icon }) {
  const packDir = path.join(gameDir, 'resourcepacks', PACK_NAME);
  fs.rmSync(packDir, { recursive: true, force: true });
  const want = wanted(ids);
  if (!Object.keys(want).length) { setPackEnabled(gameDir, false); return 0; }
  const jar = jars.find(j => fs.existsSync(j));
  if (!jar) throw new Error('istemci jar dosyası bulunamadı');
  const zip = new AdmZip(jar);
  let n = 0;
  for (const e of zip.getEntries()) {
    for (const [type, pk] of Object.entries(want)) {
      if (!RX[type].test(e.entryName)) continue;
      const out = path.join(packDir, e.entryName);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, recolor(e.getData(), type, PALS[pk]));
      n++;
    }
  }
  let major = 15;
  try {
    const v = JSON.parse(zip.readAsText('version.json')).pack_version || {};
    major = v.resource_major ?? v.resource ?? major;
  } catch {}
  const pack = { description: 'GaksMC Kozmetikler' };
  pack.pack_format = major;
  if (major >= 69) { pack.min_format = major; pack.max_format = major; }
  else pack.supported_formats = { min_inclusive: major, max_inclusive: major };
  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(path.join(packDir, 'pack.mcmeta'), JSON.stringify({ pack }));
  try { if (icon) fs.copyFileSync(icon, path.join(packDir, 'pack.png')); } catch {}
  setPackEnabled(gameDir, n > 0);
  return n;
}

module.exports = { PALS, TYPES, catalog, applyCosmetics, recolor, wanted };
