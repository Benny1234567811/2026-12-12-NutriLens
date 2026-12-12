/**
 * NutriLens Decision Intelligence Engine (NDIE)
 * — Main Pipeline Orchestrator —
 *
 * Chains 12 independent stages into a complete decision pipeline.
 * Each stage receives the shared context object, enriches it, and
 * passes it forward.
 *
 * Two entry modes:
 *   A) imageBase64 — Vision AI OCR creates a dynamic scan from a photo
 *   B) scanId — analyzes an existing scan record from the database
 */

const db = require("../db");

// Per-stage timeout (ms). A single slow AI/network call must fail gracefully
// (and be recorded as a stage error) rather than hanging the whole pipeline.
// 12s is comfortably above a healthy request but well under the 45s total budget.
const STAGE_TIMEOUT_MS = 12000;

// Human-friendly labels for live progress streaming. Each stage name maps to a
// short, user-facing message shown in the scanner while the pipeline advances.
const STAGE_LABELS = {
  scanInput: "Reading label…",
  ocrProcessing: "Extracting text & ingredients…",
  productRecognition: "Querying Open Food Facts database…",
  userProfileRetrieval: "Checking personalized profile…",
  productDataRetrieval: "Consolidating product data…",
  languageDetection: "Detecting language…",
  translation: "Translating ingredients…",
  ingredientAnalysis: "Analyzing ingredient safety…",
  nutritionFactsAnalysis: "Evaluating nutrition facts…",
  scientificEvidence: "Consulting scientific references…",
  confidenceEngine: "Computing confidence…",
  recommendationGenerator: "Generating recommendation…",
};

/**
 * Run one stage with a hard timeout. If the stage exceeds STAGE_TIMEOUT_MS it is
 * rejected here (instead of blocking the pipeline indefinitely) and the error is
 * surfaced to the caller as a normal stage error.
 */
async function runStageWithTimeout(stageModule, ctx, dbClient) {
  return Promise.race([
    stageModule.process(ctx, dbClient),
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(`Stage timed out after ${STAGE_TIMEOUT_MS}ms`)),
        STAGE_TIMEOUT_MS
      )
    ),
  ]);
}

const stages = [
  { name: "scanInput",                module: require("./stages/01-scan-input") },
  { name: "ocrProcessing",            module: require("./stages/02-ocr-processing") },
  { name: "languageDetection",        module: require("./stages/03-language-detection") },
  { name: "translation",              module: require("./stages/04-translation") },
  { name: "productRecognition",       module: require("./stages/05-product-recognition") },
  { name: "userProfileRetrieval",     module: require("./stages/06-user-profile-retrieval") },
  { name: "productDataRetrieval",     module: require("./stages/07-product-data-retrieval") },
  { name: "ingredientAnalysis",       module: require("./stages/08-ingredient-analysis") },
  { name: "nutritionFactsAnalysis",   module: require("./stages/09-nutrition-facts-analysis") },
  { name: "scientificEvidence",       module: require("./stages/10-scientific-evidence-retrieval") },
  { name: "confidenceEngine",         module: require("./stages/11-confidence-engine") },
  { name: "recommendationGenerator",  module: require("./stages/12-recommendation-generator") },
];

/**
 * Run the full decision pipeline.
 *
 * @param {Object} options
 * @param {string} [options.scanId]      — existing scan ID (legacy/DB mode)
 * @param {string} [options.imageBase64] — base64-encoded photo (Vision AI mode)
 * @param {string} [options.userId]      — optional user ID for personalization
 * @param {string[]} [options.skip]      — stage names to skip
 * @param {boolean} [options.failFast]   — stop on first error (default: false)
 * @returns {Object} { recommendation, context, timing, errors, scanId }
 */
async function run(options = {}) {
  const {
    scanId = null,
    imageBase64 = null,
    userId = null,
    inlineProfile = null,
    preferredLanguages = null,
    skip = [],
    failFast = false,
    onStage = null, // optional progress callback: onStage({ name, label, status })
    offScan = null, // pre-populated OFF product (fast-path, bypasses Vision OCR)
  } = options;

  const emit = (name, status) => {
    if (typeof onStage === "function") {
      try {
        onStage({ name, label: STAGE_LABELS[name] || name, status });
      } catch (_) {
        /* progress callback must never break the pipeline */
      }
    }
  };


  const ctx = {
    scanId,
    imageBase64,
    userId,
    inlineProfile,
    preferredLanguages,
    offScan,
    startedAt: new Date().toISOString(),
  };

  const timing = {};
  const errors = [];

  const mode = imageBase64 ? "Vision AI" : "Database";
  console.log(`\n[ndie] Pipeline START — mode: ${mode}, scan: ${scanId || "dynamic"}, user: ${userId || "anonymous"}`);
  console.log(`[ndie] ${stages.length} stages configured`);

  // ── PARALLELIZATION PLAN ──────────────────────────────────────────
  // Three independent, potentially-slow data sources are fetched concurrently
  // to collapse the old ~68s sequential wall-clock into the slowest single call:
  //   1. OCR / Vision AI      (stage 2) — reads the image
  //   2. User profile         (stage 6) — reads userId/inlineProfile
  //   3. Open Food Facts      (stage 5) — reads the barcode
  //
  // Stage 5 technically needs the barcode produced by stage 2, so we launch
  // 2+6 in parallel first, then run 5 (which by then has the barcode), then
  // continue through the remaining sequential stages.
  const stageMap = Object.fromEntries(stages.map((s) => [s.name, s]));

  const runOne = async (stageName) => {
    const stage = stageMap[stageName];
    if (!stage || skip.includes(stageName)) {
      return;
    }
    const stageStart = Date.now();
    emit(stageName, "start");
    try {
      console.log(`[Pipeline] Starting stage ${stageName} (parallel group) at ${new Date().toISOString()}`);
      await runStageWithTimeout(stage.module, ctx, db);
        emit(stageName, "done");
    } catch (err) {
      console.error('[Pipeline Stage Error]', stageName + ':', err.stack || err.message);
      errors.push({ stage: stageName, message: err.message, stack: err.stack });
        emit(stageName, "error");
      if (failFast) throw new Error(`Stage "${stageName}" failed: ${err.message}`);
    }
    timing[stageName] = Date.now() - stageStart;
    console.log(`[ndie]   ✅ ${stageName}: ${timing[stageName]}ms`);
  };

  // 1. Scan input (fast, sets up ctx.scan)
  await runOne("scanInput");

  // 2. Run OCR and user-profile retrieval CONCURRENTLY (skip OCR if OFF
  //    fast-path already resolved the product via barcode), then OFF lookup.
  if (ctx.hasOffScan) {
    // OFF fast-path: product already known — skip Vision OCR entirely.
    await runOne("userProfileRetrieval");
  } else if (mode === "Vision AI") {
    await Promise.all([
      runOne("ocrProcessing"),
      runOne("userProfileRetrieval"),
    ]);
  } else {
    // DB mode: still parallelize profile + product recognition safely
    await runOne("ocrProcessing");
    await runOne("userProfileRetrieval");
  }

  // 3. Open Food Facts lookup now has the barcode from OCR.
  await runOne("productRecognition");

  // 4. Remaining stages in their original sequence.
  const remainingOrder = [
    "languageDetection",
    "translation",
    "productDataRetrieval",
    "ingredientAnalysis",
    "nutritionFactsAnalysis",
    "scientificEvidence",
    "confidenceEngine",
    "recommendationGenerator",
  ];

  for (const stageName of remainingOrder) {
    await runOne(stageName);
  }

  const totalMs = Object.values(timing).reduce((sum, t) => sum + t, 0);
  console.log(`[ndie] Pipeline END — ${totalMs}ms total (${Object.keys(timing).length}/${stages.length} stages)`);

  if (Object.keys(timing).length > 0) {
    const slowest = Object.entries(timing).sort(([, a], [, b]) => (b - a))[0];
    console.log(`[ndie] 🐌 Slowest stage: ${slowest[0]} (${slowest[1]}ms)`);
  }
  if (errors.length > 0) {
    console.warn(`[ndie] ⚠️  ${errors.length} stage(s) had errors:`, errors.map(e => e.stage).join(', '));
  }

  return {
    recommendation: ctx.recommendation || null,
    context: {
      scanId: ctx.scanId || ctx.scan?.id || null,
      userId: ctx.userId,
      product: ctx.product || null,
      detectedLanguage: ctx.detectedLanguage || null,
      preferredLanguages: ctx.userProfile?.preferredLanguages || ctx.preferredLanguages || null,
      confidence: ctx.confidence || null,
      ingredientSummary: ctx.ingredientAnalysis?.summary || null,
      nutritionAvailable: ctx.nutritionAnalysis?.available || false,
    },
    timing: { ...timing, total: totalMs },
    errors,
    completedAt: new Date().toISOString(),
  };
}

async function persistResults(scanId, result) {
  const rec = result.recommendation;
  if (!rec) { console.warn("[ndie] No recommendation to persist"); return; }

  const updateData = {
    decision: rec.status,
    decision_label_en: statusToLabel(rec.status),
    decision_label_zh: statusToLabelZh(rec.status, result.context?.preferredLanguages?.[0]),
    reasons_json: JSON.stringify(rec.keyReasons || []),
    scientific_explanation_en: rec.summary || null,
    scientific_explanation_zh: null,
    concerns_en: (rec.warnings || []).map((w) => w.message).join("; ") || null,
    concerns_zh: null,
    alternatives_json: JSON.stringify(rec.betterAlternatives || {}),
  };

  try {
    await db.update("scans", scanId, updateData);
    console.log(`[ndie] Results persisted to scans/${scanId}`);
  } catch (err) {
    console.error(`[ndie] Failed to persist results:`, err.message);
    throw err;
  }
}

function statusToLabel(s) {
  return { recommended: "Recommended", use_caution: "Use Caution", not_recommended: "Not Recommended", unclear_label: "Unclear Label" }[s] || "Unknown";
}
function statusToLabelZh(s, languageId) {
  if (languageId === "zh-TW") {
    return { recommended: "推薦", use_caution: "謹慎使用", not_recommended: "不推薦", unclear_label: "標籤不清晰" }[s] || "未知";
  }
  return { recommended: "推荐", use_caution: "谨慎使用", not_recommended: "不推荐", unclear_label: "标签不清晰" }[s] || "未知";
}

module.exports = { run, persistResults, stages, STAGE_LABELS };
