import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { salonLayout, pack, F, PX, dz, at, EDGE, GAP, Y_SOFA, SURFACE_CAP, type SalonCfg, type B } from '../src/ui/scene/Salon';

/* SAHNE KURAL KAPISI (Doruk, 2026-12-10): sahnede görünen her eşya ölçek, destek yüzeyi, montaj tipi, temas gölgesi,
   perspektif ve çakışma kurallarına kodla uymak zorunda; boş ve uygun bir yüzey varken hiçbir eşya gizlenemez.
   Bu test yerleşim kodunu her kombinasyonda koşturur; bir ihlal CI'ı kırar. Kurallar: scripts/scene/KURALLAR.md */

const ASSETS = 'src/ui/scene/assets/';
/** salon kamerası düz önden, göz ~120 cm: üst yüzeyi görünen (gözün altındaki) yüzeyler destek olabilir */
const EYE_CM = 120;
const SURFACE_H: Record<string, number> = { 'konsol': 60, 'yan-sehpa': 55, 'orta-sehpa': 45, 'kitaplık': 90 };
/** Doruk'un tablosu (2026-12-10): eşya -> izinli yüzeyler (birincil önce). Yerleşim kodundan bağımsız kopya. */
const ALLOWED: Record<string, string[]> = {
  clock: ['konsol', 'yan-sehpa', 'kitaplık'], trophy: ['konsol', 'kitaplık', 'yan-sehpa'], gramophone: ['konsol', 'yan-sehpa', 'orta-sehpa'],
  fish: ['konsol', 'yan-sehpa', 'orta-sehpa'], hamster: ['konsol', 'yan-sehpa', 'orta-sehpa'],
  tulips: ['yan-sehpa', 'orta-sehpa', 'konsol'], lava: ['konsol', 'yan-sehpa', 'kitaplık'],
};
/** montaj tipi: masa üstü eşyalar yalnız yüzeyde, kuş tavan kancasında, bağlama duvarda, at hiçbir zaman salonda */
const MOUNT: Record<string, string[]> = { bird: ['tavan'], cat: ['minder', 'yatak', 'zemin'], dog: ['zemin'], rabbit: ['zemin'], turtle: ['zemin'], baglama: ['duvar'] };
/** onaylı gerçek ölçüler (cm, genişlik) - büyük ve onaylı eşyalar: F tablosu bunlardan sapamaz. */
const APPROVED_CM: Record<string, number> = { dog: 76, cat: 23.75, rabbit: 22, turtle: 28, bird: 32 };
/** GERÇEK DÜNYA BOY ARALIKLARI (cm, yükseklik; Doruk 2026-12-10 "saat TV kadar yüksek, kupa orantısız küçük"). Sahne yüksekliği
 *  F genişliği / en-boy oranından hesaplanır ve bu aralıkta olmak zorunda. Yerleşim kodundan bağımsız kopya. */
const REAL_H: Record<string, [number, number]> = {
  clock: [32, 45], trophy: [24, 36], gramophone: [42, 60], fish: [18, 28], hamster: [28, 42], tulips: [40, 55], lava: [33, 45], baglama: [90, 110],
};
/** eşyalar arası oran: soldaki her zaman sağdakinden uzun (aynı derinlikte aynı oranda çizilir) */
const TALLER: [string, string][] = [['gramophone', 'clock'], ['clock', 'trophy'], ['tulips', 'trophy'], ['tv', 'clock']];
const hCm = (k: string) => F[k].cm / F[k].ar;
const WINDOW = { L: 540, R: 786, T: 0, B: 282 };
const base = (id: string) => id.replace(/-\d+$/, '');

const PETS = [[], ['dog'], ['cat'], ['bird'], ['fish'], ['hamster'], ['dog', 'dog', 'cat', 'cat', 'cat'], ['dog', 'cat', 'rabbit', 'turtle', 'bird', 'fish'],
  ['fish', 'hamster', 'cat'], ['turtle', 'rabbit', 'fish', 'dog'], ['horse', 'cat', 'fish'], ['bird', 'fish', 'turtle']];
function* combos(): Generator<SalonCfg> {
  for (const sofa of ['sofa_velvet', 'sofa_linen', null])
    for (const tv of ['tv_tube', 'tv_flat', null] as const)
      for (const shelf of [undefined, 'shelf_books', 'shelf_ladder', 'shelf_walnut'])
        for (let m = 0; m < 128; m++) {
          const b = (i: number) => !!(m & (1 << i));
          for (const pets of PETS)
            yield { sofa, tv, shelf, tulips: b(0), lava: b(1), cat: b(2), clock: b(3), trophy: b(4), gramophone: b(5), teaset: b(6), baglama: (m + pets.length) % 3 === 0, lantern: m % 2 === 0, fig: m % 5 === 0, pets };
        }
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
const hit = (a: { L: number; R: number; T: number; B: number }, b: { L: number; R: number; T: number; B: number }) => a.L < b.R && b.L < a.R && a.T < b.B && b.T < a.B;

describe('sahne kural kapısı: salon', () => {
  it('ölçek tablosu onaylı gerçek ölçülerle aynı', () => {
    for (const [k, cm] of Object.entries(APPROVED_CM)) expect(F[k].cm, k).toBe(cm);
  });

  it('konsol, yan sehpa ve orta sehpa salonun sabit kabuğu: hiçbir mobilya seçimi onları kaldırmaz (Doruk, 11. senaryo)', () => {
    for (const tv of ['tv_tube', 'tv_flat', null] as const) for (const sofa of ['sofa_velvet', null]) {
      const ids = salonLayout({ sofa, tv, shelf: undefined, artK: null, lampK: null, tulips: false, teaset: false }).surfaces.map((q) => q.id);
      expect(ids).toEqual(expect.arrayContaining(['yan-sehpa', 'orta-sehpa']));
      // düz TV konsolun üstünü kaplar: konsol yüzeyi yalnız o zaman yok
      expect(ids.includes('konsol'), String(tv)).toBe(tv !== 'tv_flat');
    }
  });

  it('küçük eşyalar gerçek boyda ve birbirine göre orantılı (sahne ölçeği envanter ikonundan bağımsız)', () => {
    for (const [k, [lo, hi]] of Object.entries(REAL_H)) {
      expect(hCm(k), `${k} boyu`).toBeGreaterThanOrEqual(lo);
      expect(hCm(k), `${k} boyu`).toBeLessThanOrEqual(hi);
    }
    for (const [a, b] of TALLER) expect(hCm(a), `${a} > ${b}`).toBeGreaterThan(hCm(b) * 1.1);
    // saat TV'nin yanında onun boyuna yaklaşmaz (Doruk: "tüplü TV kadar yüksek görünüyor")
    expect(hCm('clock') / hCm('tv')).toBeLessThan(0.65);
  });

  it('her kombinasyonda her eşya kurallara uyar, uygun yer varken hiçbir şey gizlenmez', () => {
    const errs: string[] = []; let n = 0;
    for (const c of combos()) {
      n++;
      const L = salonLayout(c), tag = JSON.stringify(c);
      const bad = (m: string) => { if (errs.length < 20) errs.push(`${m} :: ${tag}`); };
      const tvL = L.tv.x - L.tv.w / 2, tvR = L.tv.x + L.tv.w / 2;
      // --- yüzeydeki eşyalar
      for (const t of L.put) {
        const S = L.surfaces.find((q) => q.id === t.on);
        if (!S) { bad(`${t.k}: bilinmeyen yüzey ${t.on}`); continue; }
        if (!ALLOWED[t.k]?.includes(base(t.on))) bad(`${t.k}: ${t.on} izinli yüzeyi değil`);
        if (SURFACE_H[base(t.on)] >= EYE_CM) bad(`${t.k}: ${t.on} göz hizasının üstünde`);
        if (!near(t.w, F[t.k].cm * PX * S.s)) bad(`${t.k}: ölçek ${t.w.toFixed(1)} px`);
        if (!near(t.y, S.y)) bad(`${t.k}: yüzeye oturmuyor`);
        const l = t.x - t.w / 2, r = t.x + t.w / 2;
        if (l < S.L - 0.01 || r > S.R + 0.01) bad(`${t.k}: ${t.on} kenar payı yok`);
        if (S.tv && l < tvR + 8 * PX - 0.01 && r > tvL - 8 * PX + 0.01) bad(`${t.k}: TV'nin yanında sıkışık (8 cm'den az)`);
        // ön plandaki eşya minderdeki kedinin önünü kapatmaz
        for (const p of L.pf) if (p.onSeat && l < p.x + p.w / 2 && p.x - p.w / 2 < r && t.y - t.h < p.y && base(t.on) === 'orta-sehpa') bad(`${t.k}: kedinin önünü kapatıyor`);
        // fanus çay tepsisinin yanında değil (aynı sehpada iki su kabı yapay durur)
        if (t.k === 'fish' && (S.fixed ?? []).length) bad('fanus çay tepsisiyle aynı sehpada');
        for (const f of S.fixed ?? []) if (l < f.R + GAP - 0.01 && r > f.L - GAP + 0.01) bad(`${t.k}: çay tepsisi ile çakışıyor`);
        for (const o of L.put) if (o !== t && o.on === t.on && l < o.x + o.w / 2 + GAP - 0.01 && r > o.x - o.w / 2 - GAP + 0.01) bad(`${t.k}/${o.k}: yapışık`);
        if (t.k !== 'tulips' && t.k !== 'lava' && !existsSync(ASSETS + F[t.k].f + '-golge.webp')) bad(`${t.k}: temas gölgesi yok`);
      }
      if (c.tv === 'tv_tube' && (tvL < L.cL + EDGE - 0.01 || tvR > L.cR - EDGE + 0.01)) bad('TV konsoldan taşıyor');
      for (const [id, cap] of Object.entries(SURFACE_CAP)) for (const S of L.surfaces.filter((q) => base(q.id) === id))
        if (L.put.filter((t) => t.on === S.id).length > cap) bad(`${S.id}: kalabalık (${cap}'ten çok eşya)`);
      // --- gizlenen eşya: izinli yüzeylerinden hiçbirinde yer olmamalı
      for (const k of L.hidden) for (const g of ALLOWED[k]) for (const S of L.surfaces.filter((q) => base(q.id) === g)) {
        const on = L.put.filter((t) => t.on === S.id).map((t) => t.k);
        if (on.length < SURFACE_CAP[g] && pack(S, [...on, k])) bad(`${k} gizlendi ama ${S.id} üzerinde yer var`);
      }
      // --- öncelik: daha değerli bir eşya gizlenirken onun izinli yüzeyinde daha değersiz bir eşya duruyorsa ve yer değiştirince sığıyorsa hata
      const W: Record<string, number> = { clock: 3, trophy: 3, gramophone: 3, fish: 3, hamster: 3, tulips: 2, lava: 2 };
      for (const k of L.hidden) for (const t of L.put) if (W[t.k] < W[k] && ALLOWED[k].includes(base(t.on))) {
        const S = L.surfaces.find((q) => q.id === t.on)!;
        if (pack(S, L.put.filter((o) => o.on === S.id && o !== t).map((o) => o.k).concat(k))) bad(`${k} gizlendi, ${t.k} onun yerinde (${S.id})`);
      }
      // --- hayvanlar
      const kinds = [...L.pf.map((p) => p.k), ...L.put.filter((t) => t.k === 'fish' || t.k === 'hamster').map((t) => t.k), ...(L.brd ? ['bird'] : [])];
      if (kinds.length > 3) bad(`sahnede ${kinds.length} hayvan (en çok 3)`);
      if (new Set(kinds).size !== kinds.length) bad('aynı türden iki hayvan');
      if (kinds.includes('horse')) bad('at salonda');
      // yüzey hayvanı (fanus, hamster kafesi) istenmiş ama yok, sahnede 3'ten az hayvan var: boş yerde ya da daha değersiz bir dekorun yerinde sığıyorsa hata
      for (const k of ['fish', 'hamster']) if (c.pets?.includes(k) && !kinds.includes(k) && kinds.length < 3) for (const g of ALLOWED[k]) for (const S of L.surfaces.filter((q) => base(q.id) === g)) {
        const on = L.put.filter((t) => t.on === S.id);
        if (on.length < SURFACE_CAP[g] && pack(S, [...on.map((t) => t.k), k])) bad(`${k} gösterilmedi ama ${S.id} üzerinde yer var`);
        for (const t of on) if (W[t.k] < W[k] && pack(S, on.filter((o) => o !== t).map((o) => o.k).concat(k))) bad(`${k} gösterilmedi, ${t.k} onun yerinde (${S.id})`);
      }
      for (const p of L.pf) {
        const mount = p.inBed ? 'yatak' : p.onSeat ? 'minder' : 'zemin';
        if (!MOUNT[p.k]?.includes(mount)) bad(`${p.k}: ${mount} montajı yasak`);
        const s = p.inBed ? dz(L.cb!.y) : p.onSeat ? dz(Y_SOFA) : dz(p.y);
        if (!near(p.w, F[p.k].cm * PX * s)) bad(`${p.k}: ölçek`);
        if (p.onSeat) {
          const [b0, b1] = L.pr.seat;
          if (!(p.y > at(L.so, b0) && p.y < at(L.so, b1))) bad(`${p.k}: patiler minderin üst düzleminde değil`);
          if (!c.sofa) bad(`${p.k}: kanepe yokken minderde`);
        }
        if (!p.inBed && !existsSync(ASSETS + F[p.k].f + '-golge.webp')) bad(`${p.k}: temas gölgesi yok`);
        if (mount === 'zemin' && (p.y < 458 || p.x - p.w / 2 < 0 || p.x + p.w / 2 > 1024)) bad(`${p.k}: zeminde değil ya da kadraj dışında`);
      }
      const floor = L.pf.filter((p) => !p.inBed && !p.onSeat);
      for (const a of floor) for (const b of floor) if (a !== b && Math.abs(a.y - b.y) < 34 && a.x - a.w * 0.48 < b.x + b.w * 0.48 && b.x - b.w * 0.48 < a.x + a.w * 0.48) bad(`${a.k}/${b.k}: footprint çakışması`);
      const R = (q: { x: number; y: number; w: number; h: number }) => ({ L: q.x - q.w / 2, R: q.x + q.w / 2, T: q.y - q.h, B: q.y });
      if (L.brd) { if (hit(R(L.brd), WINDOW)) bad('kafes pencerenin önünde'); if (!near(L.brd.w, F.bird.cm * PX)) bad('kafes ölçeği'); }
      // --- duvardaki bağlama
      if (L.bag) {
        const r = R(L.bag);
        if (hit(r, { ...WINDOW, L: WINDOW.L - 56, R: WINDOW.R + 56 })) bad('bağlama pencereye çok yakın (çerçeveyle arasında 56 px açık duvar olmalı)');
        if (c.artK !== null && hit(r, R(L.art))) bad('bağlama tablonun üstünde');
        if (L.brd && hit(r, R(L.brd))) bad('bağlama kafesle çakışıyor');
        if (r.L < 0 || r.R > 1024) bad('bağlama kadraj dışında');
        if (!near(L.bag.w, F.baglama.cm * PX)) bad('bağlama ölçeği');
        // asılı okunmalı: hiçbir mobilyanın/eşyanın arkasına girmez, altındaki en yüksek şeyin üstünde nefes payı bırakır
        const under = [L.so, L.sideT, L.lamp, L.con, c.tv === 'tv_tube' ? L.tv : null, L.sh, L.vase, L.lv, ...L.onTop].filter(Boolean).map((q) => R(q as B));
        for (const u of under) if (r.L < u.R && u.L < r.R && r.B > u.T - 10) bad('bağlama bir mobilyanın arkasına giriyor');
        if (r.T < 12) bad('bağlama tavana değiyor');
        if (L.bag.y < 230) bad('bağlama çok yüksekte (çivi göz hizasının çok üstünde)');
      }
      if (!c.baglama && L.bag) bad('bağlama yokken çizildi');
      // --- duvar eşyaları (tablo, bağlama, kafes) arasında nefes payı: aynı bölgede üst üste yığılmaz
      const wall = [c.artK !== null ? L.art : null, L.bag, L.brd].filter(Boolean).map((q) => R(q as B));
      for (let i = 0; i < wall.length; i++) for (let j = i + 1; j < wall.length; j++) {
        const a = wall[i], b2 = wall[j];
        if (a.L - 20 < b2.R && b2.L - 20 < a.R && a.T < b2.B && b2.T < a.B) bad('duvar eşyaları birbirine çok yakın');
      }
      // --- kadraj: hayvanlar ve yüzey eşyaları çerçeveden taşmaz (incir ve raf bilerek kırpılan V4 çapalarıdır)
      for (const q of [...L.pf, ...L.put]) { const r = R(q); if (r.L < 2 || r.R > 1022 || r.B > 572) bad(`${q.k}: kadraj kenarında kırpılıyor`); }
      // --- belirlenimcilik
      if (n % 97 === 0 && JSON.stringify(salonLayout(c)) !== JSON.stringify(L)) bad('aynı girdi farklı yerleşim');
    }
    expect(errs, errs.join('\n')).toEqual([]);
    expect(n).toBeGreaterThan(40000);
  });

  it('Doruk 14a/14b/14c: TV kayar, yer varken saat, fanus, kupa kaybolmaz', () => {
    const b = { sofa: 'sofa_velvet', tv: 'tv_tube' as const, tulips: true, teaset: true };
    expect(salonLayout({ ...b }).tvShift).toBe(false);                       // V4 düzeni korunur
    const a = salonLayout({ ...b, clock: true });
    expect(a.put.find((t) => t.k === 'clock')?.on).toBe('konsol'); expect(a.hidden).toEqual([]);   // gerçek boy saat (40 cm) TV'nin yanına sığar
    const c14b = salonLayout({ ...b, clock: true, trophy: true, pets: ['fish'] });
    expect(c14b.put.map((t) => t.k).sort()).toEqual(expect.arrayContaining(['clock', 'trophy']));
    expect(c14b.hidden.filter((k) => k !== 'tulips')).toEqual([]);
    const c14c = salonLayout({ ...b, clock: true, lava: true });
    expect(c14c.put.map((t) => t.k)).toContain('clock');
    // 15a: üç yadigâr + lale, çay tepsisi yok: yadigârlar dekordan önce gelir, gramofon kaybolmaz
    const c15a = salonLayout({ ...b, teaset: false, gramophone: true, clock: true, trophy: true });
    expect(c15a.hidden).not.toContain('gramophone');
    // 15d: fanus (ağırlık 3) lale (2) yüzünden kaybolmaz
    const c15d = salonLayout({ ...b, teaset: false, shelf: 'shelf_books', lava: true, clock: true, gramophone: true, pets: ['fish'] });
    expect(c15d.surfPets).toContain('fish');
  });
});

/* Yaşayan evler pilotu (2026-12-14): tadilatın boyası yalnız salonun mevcut kod renklendirmeleridir (yeni görsel yok);
   hiçbir yerleşimi değiştirmez: aynı eşyalar aynı yerde, aynı gizlenenler. Boya her zaman meşe parkeyle gelir. */
describe('sahne kural kapısı: tadilat boyası (yaşayan evler)', () => {
  it('boya yerleşimi değiştirmez, yalnız onaylı renk anahtarlarını kullanır', async () => {
    const { salonFrom } = await import('../src/ui/scene/Salon');
    const { ALL_WALL_FINISHES: WALL_FINISHES } = await import('../src/engine/home-story');   // retired dusty blue too: old saves still draw it
    const owned = [{}, { sofa: 'sofa_velvet', lamp: 'lamp_brass', art: 'art_botanical', rug: 'rug_kilim', shelf: 'shelf_books', plant: 'plant_tulips' },
      { sofa: 'sofa_linen', tv: 'tv_flat', lamp: 'lamp_lava', petbed: 'bed_cat' }, { sofa: 'sofa_basic', tv: 'tv_tube', shelf: 'shelf_ladder', plant: 'plant_fig' }];
    let n = 0;
    for (const o of owned) for (const pets of PETS) for (const hl of [[], ['clock', 'teaset'], ['clock', 'trophy', 'gramophone', 'baglama']]) {
      const plain = salonLayout(salonFrom(o, hl, pets));
      for (const f of WALL_FINISHES) {
        const cfg = salonFrom(o, hl, pets, f.id);
        expect(cfg.wall).toBe(f.id);
        expect(cfg.floor).toBe('oak');
        const L = salonLayout(cfg);
        expect(JSON.stringify([L.put, L.pf, L.brd, L.bag, L.hidden])).toBe(JSON.stringify([plain.put, plain.pf, plain.brd, plain.bag, plain.hidden]));
        n++;
      }
    }
    expect(n).toBe(owned.length * PETS.length * 3 * WALL_FINISHES.length);
  });
});
