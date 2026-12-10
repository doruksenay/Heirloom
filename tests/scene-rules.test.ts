import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { salonLayout, F, PX, dz, at, EDGE, GAP, Y_SOFA, type SalonCfg } from '../src/ui/scene/Salon';

/* SAHNE KURAL KAPISI (Doruk, 2026-12-10): sahnede görünen her eşya ölçek, destek yüzeyi, montaj tipi, temas gölgesi,
   perspektif ve çakışma kurallarına kodla uymak zorunda. Bu test yerleşim kodunu her kombinasyonda koşturur; bir ihlal
   CI'ı kırar. Elle hazırlanmış taslak görsel gösterilmez: görseller bu kodun çıktısıdır. Kurallar: scripts/scene/KURALLAR.md */

const ASSETS = 'src/ui/scene/assets/';
/** salon kamerası düz önden, göz ~120 cm: üst yüzeyi görünen (gözün altındaki) yüzeyler destek olabilir */
const EYE_CM = 120;
/** destek yüzeyleri: kimlik öneki -> yüzeyin yerden yüksekliği (cm) ve derinliği (taban y'si) */
const SURFACES: Record<string, { hCm: number; baseY: number }> = { 'konsol': { hCm: 60, baseY: 458 }, 'yan-sehpa': { hCm: 55, baseY: 460 } };
/** montaj tipi: masa üstü eşyalar yalnız yüzeyde, kuş yalnız tavan kancasında, at hiçbir zaman salonda */
const MOUNT: Record<string, string[]> = {
  clock: ['yüzey'], trophy: ['yüzey'], fish: ['yüzey'], bird: ['tavan'], cat: ['minder', 'yatak', 'zemin'],
  dog: ['zemin'], rabbit: ['zemin'], turtle: ['zemin'],
};
/** onaylı gerçek ölçüler (cm, genişlik): F tablosu bunlardan sapamaz. Değişiklik Doruk onayıyla buraya da yazılır. */
const APPROVED_CM: Record<string, number> = { dog: 76, cat: 23.75, rabbit: 22, turtle: 28, bird: 32, fish: 24, clock: 38, trophy: 16 };
const WINDOW = { L: 540, R: 786, T: 0, B: 282 };

const PETS = [[], ['dog'], ['cat'], ['bird'], ['fish'], ['dog', 'dog', 'cat', 'cat', 'cat'], ['dog', 'cat', 'rabbit', 'turtle', 'bird', 'fish'],
  ['fish', 'bird', 'cat'], ['turtle', 'rabbit', 'fish', 'dog'], ['horse', 'cat', 'fish'], ['bird', 'fish', 'turtle']];
function* combos(): Generator<SalonCfg> {
  for (const sofa of ['sofa_velvet', 'sofa_basic', 'sofa_linen', 'sofa_sedir', null])
    for (const tv of ['tv_tube', 'tv_flat', null] as const)
      for (let m = 0; m < 256; m++) {
        const b = (i: number) => !!(m & (1 << i));
        for (const pets of PETS)
          yield { sofa, tv, tulips: b(0), lava: b(1), cat: b(2), clock: b(3), trophy: b(4), fig: b(5), shelf: b(6) ? 'shelf_books' : undefined, lantern: b(7), pets };
      }
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

describe('sahne kural kapısı: salon', () => {
  it('ölçek tablosu onaylı gerçek ölçülerle aynı', () => {
    for (const [k, cm] of Object.entries(APPROVED_CM)) expect(F[k].cm, k).toBe(cm);
  });
  it('her kombinasyonda her eşya kurallara uyar', () => {
    const errs: string[] = []; let n = 0;
    for (const c of combos()) {
      n++;
      const L = salonLayout(c), tag = JSON.stringify(c);
      const bad = (m: string) => { if (errs.length < 20) errs.push(`${m} :: ${tag}`); };
      // --- masa üstü eşyalar
      const tvL = L.tv.x - L.tv.w / 2, tvR = L.tv.x + L.tv.w / 2;
      for (const t of L.onTop) {
        const kind = t.k;
        if (!MOUNT[kind]?.includes('yüzey')) bad(`${kind}: yüzeye konamaz`);
        const surf = Object.entries(SURFACES).find(([p]) => t.on.startsWith(p));
        if (!surf) { bad(`${kind}: bilinmeyen yüzey ${t.on}`); continue; }
        const [sid, S] = surf;
        if (S.hCm >= EYE_CM) bad(`${kind}: ${t.on} göz hizasının üstünde (üst yüzeyi görünmez)`);
        if (!near(t.w, F[kind].cm * PX * dz(S.baseY))) bad(`${kind}: ölçek ${t.w.toFixed(1)} px, beklenen ${(F[kind].cm * PX * dz(S.baseY)).toFixed(1)}`);
        const l = t.x - t.w / 2, r = t.x + t.w / 2;
        if (sid === 'konsol') {
          if (l < L.cL + EDGE - 0.01 || r > L.cR - EDGE + 0.01) bad(`${kind}: konsol kenar payı yok`);
          if (!near(t.y, L.conTop)) bad(`${kind}: konsol üst yüzeyine oturmuyor`);
          if (c.tv === 'tv_tube' && l < tvR + GAP - 0.01 && r > tvL - GAP + 0.01) bad(`${kind}: TV ile çakışıyor`);
          if (c.tv === 'tv_flat') bad(`${kind}: düz TV konsolu kaplar, konsolda yer yok`);
          if (L.lv && l < L.lv.x + L.lv.w / 2 + GAP && r > L.lv.x - L.lv.w / 2 - GAP) bad(`${kind}: lav lambası ile çakışıyor`);
        } else {
          if (c.tulips) bad(`${kind}: lale vazosunun yüzeyinde`);
          if (l < L.sideT.x - L.sideT.w * 0.42 + EDGE - 0.01 || r > L.sideT.x + L.sideT.w * 0.42 - EDGE + 0.01) bad(`${kind}: yan sehpa kenar payı yok`);
        }
        for (const o of L.onTop) if (o !== t && o.on === t.on) bad(`${kind}: aynı yüzeyde ${o.k} ile`);
        if (!existsSync(ASSETS + F[kind].f + '-golge.webp')) bad(`${kind}: temas gölgesi yok`);
      }
      // --- hayvanlar
      const kinds = [...L.pf.map((p) => p.k), ...L.onTop.filter((t) => t.k === 'fish').map(() => 'fish'), ...(L.brd ? ['bird'] : [])];
      if (kinds.length > 3) bad(`sahnede ${kinds.length} hayvan (en çok 3)`);
      if (new Set(kinds).size !== kinds.length) bad('aynı türden iki hayvan');
      if (kinds.includes('horse')) bad('at salonda');
      for (const p of L.pf) {
        const mount = p.inBed ? 'yatak' : p.onSeat ? 'minder' : 'zemin';
        if (!MOUNT[p.k]?.includes(mount)) bad(`${p.k}: ${mount} montajı yasak`);
        const s = p.inBed ? dz(L.cb!.y) : p.onSeat ? dz(Y_SOFA) : dz(p.y);
        if (!near(p.w, F[p.k].cm * PX * s)) bad(`${p.k}: ölçek ${p.w.toFixed(1)} px, beklenen ${(F[p.k].cm * PX * s).toFixed(1)}`);
        if (p.onSeat) {
          const [b0, b1] = L.pr.seat;
          if (!(p.y > at(L.so, b0) && p.y < at(L.so, b1))) bad(`${p.k}: patiler minderin üst düzleminde değil`);
          if (!c.sofa) bad(`${p.k}: kanepe yokken minderde`);
        }
        if (p.inBed && !existsSync(ASSETS + 'bed_cat-kenar.webp')) bad('kedi yatağı kenar katmanı yok');
        if (!p.inBed && !existsSync(ASSETS + F[p.k].f + '-golge.webp')) bad(`${p.k}: temas gölgesi yok`);
        if (mount === 'zemin' && (p.y < 458 || p.x - p.w / 2 < 0 || p.x + p.w / 2 > 1024)) bad(`${p.k}: zeminde değil ya da kadraj dışında`);
      }
      const floor = L.pf.filter((p) => !p.inBed && !p.onSeat);
      for (const a of floor) for (const b of floor) if (a !== b && Math.abs(a.y - b.y) < 34 && a.x - a.w * 0.48 < b.x + b.w * 0.48 && b.x - b.w * 0.48 < a.x + a.w * 0.48) bad(`${a.k}/${b.k}: footprint çakışması`);
      if (L.brd) {
        const r = { L: L.brd.x - L.brd.w / 2, R: L.brd.x + L.brd.w / 2, T: L.brd.y - L.brd.h, B: L.brd.y };
        if (r.L < WINDOW.R && WINDOW.L < r.R && r.T < WINDOW.B && WINDOW.T < r.B) bad('kafes pencerenin önünde');
        if (!near(L.brd.w, F.bird.cm * PX)) bad('kafes ölçeği');
      }
      // --- belirlenimcilik
      if (n % 97 === 0 && JSON.stringify(salonLayout(c)) !== JSON.stringify(L)) bad('aynı girdi farklı yerleşim');
    }
    expect(errs, errs.join('\n')).toEqual([]);
    expect(n).toBeGreaterThan(40000);
  });

  it('TV kaydırma yalnız daha çok eşya sığdırıyorsa devreye girer', () => {
    const base = { sofa: 'sofa_velvet', tv: 'tv_tube' as const, tulips: true };
    expect(salonLayout({ ...base }).tvShift).toBe(false);                       // V4 düzeni korunur
    const L = salonLayout({ ...base, clock: true });
    expect(L.tvShift).toBe(true); expect(L.onTop.map((t) => t.k)).toEqual(['clock']);
    expect(salonLayout({ ...base, clock: true, lava: true }).tvShift).toBe(false);   // sağ uç lavda: kaydırmak işe yaramaz
  });
});
