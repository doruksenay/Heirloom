/**
 * "First time" claims (Doruk, 2026-12-10: anything that tells the player they did something for the first time must
 * not say it again the second time). `firstClaims` finds such claims in a text as short keys ("first job",
 * "ilk iş"); `scanFirsts` plays whole families with every pack on and returns each claim one life was shown twice.
 * Used by tests/first-time.test.ts and scripts/first-time-scan.ts.
 *
 * Phrases where first/ilk is not a claim about the player (first aid, at first, the first ring of a phone call, a
 * child's first baby ...) are skipped by the word after it.
 */
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, torchHeirs, playerAge } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng } from '../src/engine/rng';
import type { Profile } from '../src/engine/types';
import { logTap, makeCtx } from '../src/engine/context';
import { interact, interactionsFor } from '../src/engine/interactions';

const EN_SKIP =
  /^(aid|name|names|language|light|class|floor|thing|things|place|round|draft|edition|lady|half|minute|minutes|line|verse|week|weeks|step|steps|person|people|row|course|prize|choice|of|and|or|the|year|years|punch|price|doctor|date|banknote|ring|five|ten|bars|civilian|rank|lieutenant|baby|dance|drawing|try|one|few|morning|dry)(?!\p{L})/u;
const TR_SKIP =
  /^(yardım|ad|adı|dil|dilinde|sırada|sırasına|başta|önce|kat|katta|hafta|haftadan|tur|turda|adım|baskı|ders|derste|yarı|yarıda|dakika|dakikada|kez|defa|olarak|ve|bakışta|günden|gençlik|ağızda|yumruğu|fiyatın|fiyatının|banknotunu|günü|çalışta|beş|on|notalarını|gelen|sabahtan|bebeği|dans|kimin|sen|bırakan|seferde|iş|birkaç|günkü|buluşma)(?!\p{L})/u;

/** "The first MX$5,400 is an interest-free overdraft": a sum in a currency written with letters, not a first time. */
const isAmount = (low: string, m: RegExpMatchArray) => /^\$#/.test(low.slice(m.index! + m[0].length));

export function firstClaims(text: string): string[] {
  const out: string[] = [];
  const low = text.toLocaleLowerCase('tr').replace(/[0-9][0-9.,]*/g, '#');
  for (const m of low.matchAll(/(?<![\p{L}-])first(?![\p{L}-])\s+([\p{L}']+)/gu)) {
    if (/\bat first\b/.test(low.slice(Math.max(0, m.index! - 3), m.index! + 5))) continue;
    if (EN_SKIP.test(m[1]) || isAmount(low, m)) continue;
    out.push(`first ${m[1]}`);
  }
  for (const m of low.matchAll(/(?<![\p{L}])(ilk|ilkini|ilkin)(?![\p{L}])\s+([\p{L}']+)/gu)) {
    if (TR_SKIP.test(m[2]) || isAmount(low, m)) continue;
    out.push(`ilk ${m[2]}`);
  }
  if (/\bfor the first time\b/.test(low)) out.push('for the first time');
  if (/(ilk kez|ilk defa)/.test(low)) out.push('ilk kez');
  return out;
}

/** "The first in the family" claims, which must not come back in a later generation either. */
const FAMILY_FIRST = /first [\p{L} ]{0,24}in (the|your|our) family|ail(e|em|en)de(n)? ilk|ailenin ilk/iu;

export interface FirstHit {
  lang: 'en' | 'tr';
  /** "first job @ act:sb_lemonade": the claim and where it came from */
  key: string;
  /** lives (or families, for FAMILY keys) that were shown it twice */
  lives: number;
  sample: string;
  sources: string[];
}

/**
 * Plays `dynasties` families per language for up to `gens` generations (random choices, four activities and two
 * interactions a year, the torch passed at 65) and records every text shown: log lines, event titles and bodies,
 * choice labels, and the activity list's descriptions of activities already done.
 */
export function scanFirsts(dynasties: number, gens: number, langs: ('en' | 'tr')[] = ['en', 'tr'], seed0 = 7000): FirstHit[] {
  const hits = new Map<string, FirstHit>();
  const add = (lang: 'en' | 'tr', key: string, text: string, sources: string[]) => {
    const k = `${lang}\t${key}`;
    const h = hits.get(k) ?? { lang, key, lives: 0, sample: text.replace(/\s+/g, ' ').slice(0, 160), sources: [] };
    h.lives++;
    for (const x of sources) if (!h.sources.includes(x)) h.sources.push(x);
    hits.set(k, h);
  };
  for (let i = 0; i < dynasties; i++)
    for (const lang of langs) {
      const seed = seed0 + i;
      const profile = { entitlements: ['bundle.all'], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } } as Profile;
      const s = newGame(
        lang === 'tr'
          ? { firstName: 'Zeynep', lastName: 'Karaca', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }
          : { firstName: 'Ada', lastName: 'Moore', gender: seed % 2 ? 'female' : 'male', countryId: seed % 3 ? 'us' : 'gb', city: 'Leeds', seed },
        profile,
      );
      s.lang = lang;
      const bot = createRng(seed * 7919 + 17);
      const family = new Map<string, number>();
      for (let g = 0; g < gens; g++) {
        const seen = new Map<string, { n: number; text: string; srcs: string[] }>();
        // one story beat (an event with its answer, one activity, one year) may repeat its own words ("Your first
        // haircut" ... "it was your first haircut"): that counts once
        let occ = new Set<string>();
        let src = 'tick';
        const record = (text: string, from: string) => {
          // the same words from two unrelated places ("first time" at the gym and on a holiday) are not a repeat:
          // key them by the event / activity / interaction, or for the year's own lines by the sentence
          const where = from === 'tick' ? text.replace(/[0-9][0-9.,]*/g, '#').replace(/\p{Lu}\p{Ll}+/gu, 'X').slice(0, 50) : from.replace(/^(choice|ev):/, '');
          for (const k0 of firstClaims(text)) {
            const k = `${k0} @ ${where}`;
            if (occ.has(k)) continue;
            occ.add(k);
            const e = seen.get(k) ?? { n: 0, text, srcs: [] };
            e.n++;
            e.srcs.push(from);
            seen.set(k, e);
          }
          if (FAMILY_FIRST.test(text)) {
            const k = `FAMILY ${text.match(FAMILY_FIRST)![0].toLocaleLowerCase('tr')} @ ${where}`;
            if (!occ.has(k)) {
              occ.add(k);
              family.set(k, (family.get(k) ?? 0) + 1);
              if (family.get(k) === 2) add(lang, k, text, [from]);
            }
          }
        };
        logTap.fn = (_s, e) => record(e.text, src);
        const settle = () => {
          let guard = 0;
          let last: unknown = null;
          while (s.pending && guard++ < 8 && s.pending !== last) {
            last = s.pending;
            occ = new Set();
            const p = s.pending;
            record(`${p.title}\n${p.body}`, `ev:${p.eventId}`);
            const opts = p.choices.filter((c) => !c.disabled);
            for (const o of opts) record(o.label, `choice:${p.eventId}`);
            if (!opts.length) break;
            choose(s, bot.pick(opts).id);
          }
        };
        const done = new Set<string>();
        settle();
        for (let y = 0; y < 130 && !s.dead; y++) {
          const c = makeCtx(s);
          const acts = activitiesFor(s.enabledPacks).filter(
            (a) => c.age >= a.minAge && (a.maxAge === undefined || c.age <= a.maxAge) && (!a.available || a.available(c)),
          );
          // the activity list is on screen every year; a description that says "your first ..." is wrong once done
          for (const a of acts) {
            if (!done.has(a.id)) continue;
            occ = new Set();
            const d = typeof a.description === 'function' ? a.description(c) : a.description;
            if (typeof d === 'string') record(d, `desc:${a.id}`);
          }
          for (let k = 0; k < 4 && !s.dead && acts.length; k++) {
            const a = bot.pick(acts);
            src = `act:${a.id}`;
            occ = new Set();
            doActivity(s, a.id);
            done.add(a.id);
            settle();
          }
          for (let k = 0; k < 2 && !s.dead && !s.pending; k++) {
            const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
            if (!rels.length) break;
            const r = bot.pick(rels);
            const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
            if (!opts.length) continue;
            const o = bot.pick(opts).id;
            src = `int:${o}`;
            occ = new Set();
            interact(s, r.personId, o);
            settle();
          }
          if (s.dead) break;
          if (playerAge(s) >= 65 && torchHeirs(s).length) {
            passTorch(s, bot.pick(torchHeirs(s)).person.id);
            break;
          }
          src = 'tick';
          occ = new Set();
          ageUp(s);
          settle();
        }
        logTap.fn = undefined;
        for (const [k, e] of seen) if (e.n >= 2) add(lang, k, e.text, [...new Set(e.srcs)]);
        if (!s.dead) break;
        const opts = heirOptions(s).map((o) => o.person);
        const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
        if (!heir) break;
        continueAsChild(s, heir.id);
        if (s.dead) break;
      }
    }
  return [...hits.values()].sort((a, b) => b.lives - a.lives);
}
