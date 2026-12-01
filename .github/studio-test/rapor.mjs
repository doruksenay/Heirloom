#!/usr/bin/env node
// Stüdyo Panosu uzaktan test raporu.
// studio-test.yml akışı testleri koştuktan sonra çalışır: test çıktısını Claude ile Türkçe özetler
// ve sonucu panonun Kalite Laboratuvarı'na test raporu olarak gönderir.
//
// Ortam değişkenleri (akış doldurur):
//   TEST_OUTPUT        Test çıktısının yazıldığı dosya
//   TEST_OUTCOME       success | failure (test adımının sonucu)
//   TEST_SUITE         Panoda görünecek süit adı (ör. "Core testleri")
//   STUDIO_PROJECT     sahip/repo
//   STUDIO_RUN_URL     GitHub Actions çalışmasının adresi
//   ANTHROPIC_API_KEY  Claude API anahtarı (yoksa özet Claude'suz yazılır)
//   STUDIO_TEST_MODEL  İsteğe bağlı model kimliği (varsayılan claude-opus-5-5)
//   STUDIO_PANEL_URL, STUDIO_ACCESS_CLIENT_ID, STUDIO_ACCESS_CLIENT_SECRET  Panoya gönderim

import { existsSync, readFileSync, appendFileSync } from "node:fs";

const env = process.env;
const outcome = env.TEST_OUTCOME === "success" ? "success" : "failure";
const suite = env.TEST_SUITE || "Testler";
const project = (env.STUDIO_PROJECT || "").toLowerCase();
const raw = env.TEST_OUTPUT && existsSync(env.TEST_OUTPUT) ? readFileSync(env.TEST_OUTPUT, "utf8") : "";
// ANSI renk kodlarını temizle; çok uzun çıktının baş ve sonunu tut (hatalar genelde sonda özetlenir).
const clean = raw.replace(/\u001b\[[0-9;]*m/g, "");
const MAX = 120_000;
const output = clean.length > MAX ? `${clean.slice(0, 20_000)}\n…(${clean.length - MAX} karakter atlandı)…\n${clean.slice(-(MAX - 20_000))}` : clean;

/** Claude'suz yedek: bilinen test araçlarının özet satırlarından sayıları çıkar. */
function countsFromText(text) {
  let passed = 0, failed = 0, found = false;
  for (const m of text.matchAll(/Failed:\s*(\d+),\s*Passed:\s*(\d+)/g)) { failed += +m[1]; passed += +m[2]; found = true; }
  if (!found) {
    const v = /Tests\s+(?:(\d+)\s+failed\s*\|\s*)?(\d+)\s+passed/.exec(text);
    if (v) { failed = +(v[1] ?? 0); passed = +v[2]; found = true; }
  }
  return found ? { passed, failed } : null;
}

async function summarize() {
  if (!env.ANTHROPIC_API_KEY) return null;
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["passed", "failed", "high", "medium", "low", "summary"],
    properties: {
      passed: { type: "integer", description: "Geçen test sayısı (çıktıda yoksa 0)" },
      failed: { type: "integer", description: "Kalan test ya da derleme hatası sayısı" },
      high: { type: "integer", description: "Oyunu bozan, oyuncunun göreceği hata sayısı" },
      medium: { type: "integer", description: "Önemli ama oyunu bozmayan hata sayısı" },
      low: { type: "integer", description: "Küçük ya da yalnızca test altyapısıyla ilgili sorun sayısı" },
      summary: { type: "string", description: "En fazla 1200 karakter Türkçe özet" },
    },
  };
  const response = await client.beta.messages.create({
    model: env.STUDIO_TEST_MODEL || "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system:
      "Bir oyun stüdyosunun CI test çıktısını okuyup panoya kısa bir Türkçe rapor yazıyorsun. " +
      "Okuyucu oyunun sahibi; teknik ayrıntıyı sade anlat. Özette: genel sonuç, kalan testlerin adları ve " +
      "her biri için muhtemel neden, varsa ilk bakılacak yer. Kod bloğu, dosya içeriği, komut ya da gizli değer yazma. " +
      "Testler geçtiyse tek cümle yeter. Sayıları yalnızca çıktıda gördüğüne dayandır, tahmin etme.",
    messages: [{
      role: "user",
      content: `Süit: ${suite}\nAdım sonucu: ${outcome === "success" ? "başarılı" : "başarısız"}\n\nTest çıktısı:\n${output || "(çıktı yok)"}`,
    }],
  });
  if (response.stop_reason === "refusal") return null;
  const text = response.content.find((b) => b.type === "text")?.text;
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

let report = null;
try {
  report = await summarize();
} catch (err) {
  console.log(`::warning::Claude özeti alınamadı: ${err?.status ?? ""} ${err?.message ?? err}`);
}

const counts = report ?? countsFromText(clean) ?? { passed: 0, failed: outcome === "success" ? 0 : 1 };
const failed = Math.max(0, Number(counts.failed) || 0);
const passed = Math.max(0, Number(counts.passed) || 0);
const result = outcome === "success" && failed === 0 ? "pass" : "fail";
const head = result === "pass" ? `${passed} test geçti.` : `${failed} test kaldı, ${passed} test geçti.`;
const summary = report?.summary ? `${head} ${report.summary}` : `${head} (Claude özeti yok: ANTHROPIC_API_KEY tanımlı değil ya da istek başarısız.)`;
const findings = report
  ? { high: report.high, medium: report.medium, low: report.low }
  : { high: failed, medium: 0, low: 0 };

if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `## ${suite}\n\n${summary}\n`);
console.log(summary);

const base = (env.STUDIO_PANEL_URL || "").replace(/\/+$/, "");
if (!base || !env.STUDIO_ACCESS_CLIENT_ID || !env.STUDIO_ACCESS_CLIENT_SECRET) {
  console.log("::warning::STUDIO_PANEL_URL ya da servis anahtarı tanımlı değil; rapor panoya gönderilmedi.");
  process.exit(0);
}
const res = await fetch(`${base}/api/ingest`, {
  method: "POST",
  redirect: "manual",
  headers: {
    "CF-Access-Client-Id": env.STUDIO_ACCESS_CLIENT_ID,
    "CF-Access-Client-Secret": env.STUDIO_ACCESS_CLIENT_SECRET,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    events: [{
      project,
      kind: "test_report",
      agent: "guardian",
      target: suite,
      status: result,
      meta: {
        title: `Uzaktan test: ${suite}`,
        result,
        high: findings.high,
        medium: findings.medium,
        low: findings.low,
        text: summary.slice(0, 2000),
        branch: env.GITHUB_REF_NAME || "",
      },
    }],
  }),
});
if (!res.ok) {
  console.log(`::warning::Pano raporu kabul etmedi (${res.status}). Servis anahtarını ve Access politikasını kontrol et.`);
}
