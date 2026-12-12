/**
 * Stage 2 — OCR Processing (Vision AI)
 *
 * Single, direct Vision AI call. No external APIs. No AbortController traps.
 * TOP-LEVEL try-catch guarantees this stage NEVER throws — always returns
 * a complete, valid payload with safe defaults for every field.
 *
 * Preserved profile & diabetes safety in Stages 9 + 12 — DO NOT MODIFY.
 */

const { getAiModel, getChatCompletionsUrl, getAiHeaders } = require("../../openrouter");

/**
 * Build an AbortSignal that fires after `ms` — a portable replacement for
 * `AbortSignal.timeout()`, which is unavailable in some JS runtimes (React Native).
 */
function buildTimeoutSignal(ms) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ms);
  // Keep the timer from keeping the event loop alive, but still abort on time.
  if (typeof timeoutId !== 'undefined' && timeoutId && timeoutId.unref) timeoutId.unref();
  return controller.signal;
}

// ── Guaranteed safe defaults if Vision AI fails entirely ──────────────
// ⚠️ When Vision AI cannot reliably read the label, we set an explicit
// "unclear" sentinel instead of fabricating a generic passing grade.
const SAFE_DEFAULTS = {
  product_name: "Unclear Label",
  product_name_en: "Unclear Label",
  brand: null,
  language: "en",
  barcode: null,
  product_category: "other",
  ingredients: [],
  nutrition_facts: {
    serving_size: "100g",
    energy_kcal: null,
    protein_g: null,
    total_fat_g: null,
    saturated_fat_g: null,
    total_carbohydrates_g: null,
    sugars_g: null,
    dietary_fiber_g: null,
    sodium_mg: null,
  },
  raw_text: "",
  is_fallback: true,
  is_unclear: true, // Signals downstream stages to emit "Please Re-scan"
};

async function runStage(ctx, db) {
  // ═══════════════════════════════════════════════════════════════════
  // TOP-LEVEL try-catch: Stage 2 MUST NEVER throw an unhandled error.
  // Any failure returns SAFE_DEFAULTS so downstream stages can proceed.
  // ═══════════════════════════════════════════════════════════════════
  try {
    // ── MODE B: Re-analysis from report screen (existing scan ID) ────
    if (!ctx.imageBase64) {
      const scanId = ctx.scan?.id;
      if (!scanId) {
        console.warn("[stage:2] No scan ID or imageBase64 — returning safe defaults");
        return buildSafeResponse(ctx, SAFE_DEFAULTS, "No scan ID or image available");
      }

      let ingredients = [];
      try {
        ingredients = await db.findWhere("ingredients", `scan_id = "${scanId}"`);
      } catch (err) {
        console.warn(`[stage:2] Ingredients lookup failed:`, err.message);
      }

      ctx.ocr = {
        rawIngredientText: ingredients.map((i) => i.original_text).filter(Boolean).join(", "),
        ingredientEntries: ingredients.map((i) => ({
          id: i.id,
          originalText: i.original_text ?? null,
          translatedEn: i.translated_en ?? null,
          translatedZh: i.translated_zh ?? null,
          category: i.category ?? null,
          isAdditive: i.is_additive ?? false,
        })),
        confidence: ingredients.length > 0 ? 0.85 : 0.0,
        source: ingredients.length > 0 ? "database" : "none",
        modelUsed: null,
        extractionMs: 0,
      };
      console.log(`[stage:2] OCR (DB mode): ${ctx.ocr.ingredientEntries.length} entries`);
      return ctx;
    }

    // ═══════════ MODE A: VISION — SINGLE DIRECT CALL ════════
    console.log(`[stage:2] Vision (${getAiModel()}) — analyzing image…`);
    const tStart = Date.now();

    // 1. Direct GPT-4o Vision call — single attempt, no retries
    const parsed = await callGPT4oVision(ctx.imageBase64);

    // 2. GUARANTEED SCHEMA — every field has a safe default
    const safeData = {
      product_name: typeof parsed.product_name === "string" && parsed.product_name
        ? parsed.product_name : SAFE_DEFAULTS.product_name,
      product_name_en: typeof parsed.product_name_en === "string" && parsed.product_name_en
        ? parsed.product_name_en : (typeof parsed.product_name === "string" ? parsed.product_name : SAFE_DEFAULTS.product_name_en),
      brand: typeof parsed.brand_name === "string" ? parsed.brand_name : SAFE_DEFAULTS.brand,
      language: typeof parsed.language === "string" ? parsed.language : SAFE_DEFAULTS.language,
      barcode: typeof parsed.detected_barcode === "string" ? parsed.detected_barcode : null,
      product_category: typeof parsed.product_category === "string" ? parsed.product_category : SAFE_DEFAULTS.product_category,
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
      nutrition_facts: {
        serving_size: typeof parsed.nutrition_facts?.serving_size === "string"
          ? parsed.nutrition_facts.serving_size : SAFE_DEFAULTS.nutrition_facts.serving_size,
        energy_kcal: safeNum(parsed.nutrition_facts?.energy_kcal),
        protein_g: safeNum(parsed.protein_g, safeNum(parsed.nutrition_facts?.protein_g, 0)),
        total_fat_g: safeNum(parsed.fat_g, safeNum(parsed.nutrition_facts?.total_fat_g, 0)),
        saturated_fat_g: safeNum(parsed.nutrition_facts?.saturated_fat_g),
        total_carbohydrates_g: safeNum(parsed.carbohydrates_g, safeNum(parsed.nutrition_facts?.total_carbohydrates_g, 0)),
        sugars_g: safeNum(parsed.sugars_g, safeNum(parsed.nutrition_facts?.sugars_g, 0)),
        dietary_fiber_g: safeNum(parsed.nutrition_facts?.dietary_fiber_g),
        sodium_mg: safeNum(parsed.nutrition_facts?.sodium_mg),
      },
      raw_text: typeof parsed.raw_text === "string" ? parsed.raw_text : SAFE_DEFAULTS.raw_text,
      is_fallback: parsed.is_fallback || false,
      is_unclear: !!(parsed.is_unclear || (Array.isArray(parsed.ingredients) && parsed.ingredients.length === 0)),
    };

    const extractionMs = Date.now() - tStart;
    const isFallback = safeData.is_fallback;
    console.log(
      `[stage:2] ${isFallback ? "⚠️ Vision AI fallback" : "✅ Vision AI complete"} ` +
      `in ${extractionMs}ms — "${safeData.product_name}", ` +
      `${safeData.ingredients.length} ingredients, sugars=${safeData.nutrition_facts.sugars_g}g`
    );

    // 3. Create scan record in PocketBase
    const scanId = await createScanRecord(db, {
      product_name: safeData.product_name,
      product_name_en: safeData.product_name_en,
      brand: safeData.brand,
      language: safeData.language,
      barcode: safeData.barcode,
      nutrition_facts: safeData.nutrition_facts,
      product_category: safeData.product_category,
      raw_text: safeData.raw_text,
    });

    // 4. Populate context for downstream stages
    ctx.scan.id = scanId;
    ctx.scan.productName = safeData.product_name;
    ctx.scan.productNameEn = safeData.product_name_en;
    ctx.scan.brand = safeData.brand;
    ctx.scan.originLanguage = safeData.language;
    ctx.scan.nutritionJson = safeData.nutrition_facts;
    ctx.scan.barcode = safeData.barcode;
    ctx.scan.category = safeData.product_category;
    ctx.scan.isDynamic = true;
    ctx.scan.isUnclear = !!(safeData.is_unclear || safeData.ingredients.length === 0);
    ctx.scanId = scanId;
    ctx.unclearLabel = ctx.scan.isUnclear;

    // 5. Build all ingredient rows first, then insert them in ONE call.
    const ingEntries = [];
    const ingRows = [];
    for (const ing of safeData.ingredients) {
      const ingName = typeof ing === "string" ? ing : (ing.name || ing.original_text || "Unknown");
      const ingTranslated = typeof ing === "string" ? ing : (ing.translated_en || ingName);
      const ingCategory = typeof ing === "object" ? (ing.category || "unknown") : "unknown";
      const ingIsAdditive = typeof ing === "object" ? (ing.is_additive || false) : false;
      const ingExplanation = typeof ing === "object" ? (ing.explanation || ing.note || null) : null;

      const ingId = crypto.randomUUID();
      ingRows.push({
        id: ingId,
        scan_id: scanId,
        original_text: ingName,
        translated_en: ingTranslated,
        translated_zh: null,
        verdict: "pending",
        category: ingCategory,
        is_additive: ingIsAdditive,
        explanation_en: ingExplanation,
        explanation_zh: null,
        health_standard: null,
      });

      ingEntries.push({
        id: ingId,
        originalText: ingName,
        translatedEn: ingTranslated,
        translatedZh: null,
        category: ingCategory,
        isAdditive: ingIsAdditive,
      });
    }

    if (ingRows.length > 0) {
      try {
        await db.insert("ingredients", ingRows);
      } catch (e) {
        console.warn("[stage:2] Ingredients insert failed:", e.message);
      }
    }

    ctx.ocr = {
      rawIngredientText: safeData.raw_text,
      ingredientEntries: ingEntries,
      confidence: isFallback ? 0.5 : 0.9,
      source: "vision",
      modelUsed: getAiModel(),
      extractionMs,
      isFallback,
    };

    console.log(
      `[stage:2] 📋 OCR complete: ${ingEntries.length} ingredients, ` +
      `scan=${scanId}, confidence=${ctx.ocr.confidence}` +
      (isFallback ? " ⚠️ FALLBACK DATA" : "")
    );

    return ctx;

  } catch (fatalError) {
    // ═══════════ ABSOLUTE LAST-RESORT CATCH ═══════════
    // If somehow the entire stage crashes, return safe defaults.
    // Downstream stages will get a valid object — no "Scan Failed".
    console.error(`[stage:2] ❌ FATAL ERROR caught by top-level try-catch:`, fatalError.message);
    console.error(`[stage:2] Stack:`, fatalError.stack?.slice(0, 300));

    return buildSafeResponse(ctx, SAFE_DEFAULTS, `Fatal error: ${fatalError.message}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Single, direct GPT-4o Vision call.
 * Returns parsed JSON or SAFE_DEFAULTS on ANY failure.
 * NEVER throws.
 */
async function callGPT4oVision(imageBase64) {
  const visionPrompt = `You are a precise food label scanner. Analyze this image (which may show a front label, back label, nutrition panel, barcode, or ingredient list) and return ONLY valid JSON. No markdown, no explanation, no code fences.

Required JSON structure:
{
  "product_name": "Full product name exactly as written",
  "brand_name": "Brand or manufacturer name",
  "sugars_g": number or 0,
  "carbohydrates_g": number or 0,
  "protein_g": number or 0,
  "fat_g": number or 0,
  "saturated_fat_g": number or null,
  "dietary_fiber_g": number or null,
  "sodium_mg": number or null,
  "energy_kcal": number or null,
  "ingredients": [
    "Ingredient 1",
    "Ingredient 2 (E621 - MSG - flavour enhancer, some people report sensitivity)",
    "Ingredient 3"
  ],
  "raw_text": "All visible text from the label, as much as you can read",
  "language": "ja" or "en" or "zh" etc,
  "detected_barcode": "1234567890123" or null if no barcode visible,
  "product_category": "snacks" or "candy" or "beverage" or "dairy" or "noodle" or "bread" or "sauce" or "frozen" or "supplement" or "other",
  "contains_allergens": ["wheat", "soy", "milk"] or []
}

Rules:
- For ingredients, include E-numbers with plain English explanations in parentheses: "E150c (Caramel Color - food colouring, IARC Group 2B possible carcinogen)"
- For nutritional values, use per-100g values if available. If only per-serving is shown, note the serving size.
- If a nutrient field is NOT visible on the label, use null (not 0). Use 0 only if the label explicitly says "0g".
- sugars_g MUST include the gram number from the label. If sugars are listed, extract them.
- If the label says "Sugar: 38g", set sugars_g: 38.
- NEVER skip or omit fields. Return the complete JSON structure even if some values are null.
- Return ONLY the JSON object. Do NOT wrap in markdown.`;

  // ── Try the API call ──────────────────────────────────────────────
  let rawContent;
  try {
    const response = await fetch(
      getChatCompletionsUrl(),
      {
        method: "POST",
        headers: getAiHeaders(),
        body: JSON.stringify({
          model: getAiModel(),
          messages: [{
            role: "user",
            content: [
              { type: "text", text: visionPrompt },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${imageBase64}`,
                  detail: "high",
                },
              },
            ],
          }],
          max_tokens: 3000,
          temperature: 0.0,
        }),
        signal: buildTimeoutSignal(12000),
      }
    );

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      console.warn(
        `[stage:2] Vision AI HTTP ${response.status} — model=${getAiModel()} url=${getChatCompletionsUrl()}`
      );
      if (errBody) {
        console.warn(`[stage:2] Vision AI error body: ${errBody.slice(0, 500)}`);
      }
      console.warn("[stage:2] returning safe defaults");
      return { ...SAFE_DEFAULTS, is_fallback: true };
    }

    const json = await response.json();
    rawContent = json.choices?.[0]?.message?.content;
  } catch (err) {
    console.warn(`[stage:2] Vision AI request failed: ${err.message} — returning safe defaults`);
    return { ...SAFE_DEFAULTS, is_fallback: true };
  }

  if (!rawContent) {
    console.warn(`[stage:2] Vision AI returned empty content — returning safe defaults`);
    return { ...SAFE_DEFAULTS, is_fallback: true };
  }

  // ── Parse JSON ────────────────────────────────────────────────────
  let jsonStr = rawContent.trim();
  jsonStr = jsonStr.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();

  try {
    const parsed = JSON.parse(jsonStr);

    if (!parsed || typeof parsed !== "object") {
      console.warn(`[stage:2] Vision AI returned non-object — using safe defaults`);
      return { ...SAFE_DEFAULTS, is_fallback: true };
    }

    if (!Array.isArray(parsed.ingredients)) {
      parsed.ingredients = [];
    }

    if (parsed.sugars_g !== undefined && parsed.sugars_g !== null) {
      parsed.sugars_g = Number(parsed.sugars_g);
      if (isNaN(parsed.sugars_g)) parsed.sugars_g = 0;
    }

    parsed.is_fallback = false;
    return parsed;

  } catch (parseErr) {
    console.warn(`[stage:2] Vision AI JSON parse failed: ${parseErr.message}`);
    console.warn(`[stage:2] Raw response (first 400 chars):`, rawContent.slice(0, 400));
    return { ...SAFE_DEFAULTS, is_fallback: true };
  }
}

/**
 * Build a safe OCR context when all else fails.
 */
function buildSafeResponse(ctx, safeData, reason) {
  console.warn(`[stage:2] Building safe response — reason: ${reason}`);

  ctx.scan = ctx.scan || {};
  ctx.scan.id = ctx.scan.id || "scan-fallback";
  ctx.scan.productName = safeData.product_name;
  ctx.scan.productNameEn = safeData.product_name_en;
  ctx.scan.brand = safeData.brand;
  ctx.scan.originLanguage = safeData.language;
  ctx.scan.nutritionJson = safeData.nutrition_facts;
  ctx.scan.barcode = safeData.barcode;
  ctx.scan.category = safeData.product_category;
  ctx.scan.isDynamic = true;
  ctx.scan.isUnclear = true;
  ctx.scanId = ctx.scan.id;
  ctx.unclearLabel = true;

  ctx.ocr = {
    rawIngredientText: safeData.raw_text,
    ingredientEntries: [],
    confidence: 0.0,
    source: "safe-fallback",
    modelUsed: null,
    extractionMs: 0,
    isFallback: true,
    isUnclear: true,
    fallbackReason: reason,
  };

  return ctx;
}

/**
 * Create a scan record in PocketBase.
 */
async function createScanRecord(db, extracted) {
  const scanId = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    await db.insert("scans", {
      id: scanId,
      product_name: extracted.product_name || "Unclear Label",
      product_name_en: extracted.product_name_en || extracted.product_name || "Unclear Label",
      product_name_zh: null,
      brand: extracted.brand || null,
      origin_language: extracted.language || null,
      image_url: null,
      decision: "pending",
      decision_label_en: "Analyzing…",
      decision_label_zh: null,
      reasons_json: [],
      nutrition_json: extracted.nutrition_facts || {},
      scientific_explanation_en: null,
      scientific_explanation_zh: null,
      concerns_en: null,
      concerns_zh: null,
      alternatives_json: {},
      barcode: extracted.barcode || null,
      manufacturer: extracted.brand || null,
      product_category: extracted.product_category || null,
      certifications_json: null,
    });
  } catch (e) {
    console.warn(`[stage:2] Scan record create failed: ${e.message}`);
  }

  return scanId;
}

/**
 * Parse a number safely — returns defaultValue if missing, NaN, or non-number.
 */
function safeNum(val, defaultValue = null) {
  if (val === null || val === undefined) return defaultValue;
  const n = Number(val);
  return isNaN(n) ? defaultValue : n;
}

module.exports = { process: runStage };
