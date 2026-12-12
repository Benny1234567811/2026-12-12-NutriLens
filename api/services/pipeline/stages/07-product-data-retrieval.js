/**
 * Stage 7 — Product Data Retrieval
 *
 * Consolidates all product-related data into a unified productData object.
 * Merges: scan metadata, ingredient list, nutrition facts, and translations.
 * This becomes the single source of truth for downstream analysis stages.
 */

const db = require("../../db");

async function process(ctx) {
  const scanId = ctx.scan.id;

  // Fetch full ingredient records for this scan
  let ingredients = [];
  try {
    ingredients = await db.findWhere("ingredients", `scan_id = "${scanId}"`);
  } catch (err) {
    console.warn(`[stage:7] Ingredient fetch failed:`, err.message);
  }

  // If DB has no ingredient records but Open Food Facts provided a full
  // ingredient text, synthesize records from OFF so downstream analysis
  // still has real data to work with.
  const offIngredientsText = ctx.product?.offIngredients || ctx.scan?.offIngredients || null;
  if (ingredients.length === 0 && offIngredientsText) {
    const offText = offIngredientsText;
    // Split on common ingredient delimiters, then filter empties.
    const parts = offText
      .split(/,|\(|\)|\*|\;|\:\.?/)
      .map((s) => s.trim())
      .filter((s) => s.length > 1);
    for (const part of parts) {
      ingredients.push({
        id: `off-${Buffer.from(part).toString("hex").slice(0, 20)}`,
        original_text: part,
        translated_en: part,
        translated_zh: null,
        category: "unknown",
        verdict: "pending",
        is_additive: false,
        explanation_en: null,
        explanation_zh: null,
      });
    }
  }

  // Merge ingredient DB data with translation data
  const mergedIngredients = ingredients.map((ing) => {
    const translation = (ctx.translations?.ingredients || []).find(
      (t) => t.id === ing.id
    );

    return {
      id: ing.id,
      originalText: ing.original_text ?? null,
      translatedEn: ing.translated_en ?? translation?.en ?? null,
      translatedZh: ing.translated_zh ?? translation?.zh ?? null,
      category: ing.category ?? null,
      verdict: ing.verdict ?? "pending",
      isAdditive: ing.is_additive ?? false,
      healthStandard: ing.health_standard ?? null,
      explanationEn: ing.explanation_en ?? null,
      explanationZh: ing.explanation_zh ?? null,
    };
  });

  // Parse nutrition facts — prefer Open Food Facts enrichment when available
  // (authoritative per-100g values vs. OCR-extracted partial values).
  let nutritionFacts = ctx.product?.offNutrition || ctx.scan?.offNutriments || null;
  if (!nutritionFacts || Object.keys(nutritionFacts).length === 0) {
    nutritionFacts = ctx.scan.nutritionJson;
    if (typeof nutritionFacts === "string") {
      try {
        nutritionFacts = JSON.parse(nutritionFacts);
      } catch {
        nutritionFacts = null;
      }
    }
  }

  ctx.productData = {
    scanId,
    product: ctx.product,
    ingredients: mergedIngredients,
    ingredientCount: mergedIngredients.length,
    nutritionFacts: nutritionFacts
      ? normalizeNutritionFacts(nutritionFacts)
      : null,
    translations: ctx.translations,
    hasNutritionFacts: nutritionFacts !== null && nutritionFacts !== undefined,
    hasIngredients: mergedIngredients.length > 0,
  };

  console.log(
    `[stage:7] Product data consolidated: ` +
    `${ctx.productData.ingredientCount} ingredients, ` +
    `nutrition: ${ctx.productData.hasNutritionFacts ? "yes" : "no"}`
  );

  return ctx;
}

/**
 * Normalize nutrition facts into a standard format regardless of source.
 * Handles per-100g, per-serving, and mixed formats.
 */
function normalizeNutritionFacts(raw) {
  if (!raw) return null;

  // The same nutrient can arrive under multiple key spellings depending on
  // source: Open Food Facts (flat `energy_kcal`, `protein_g`, `sugars_100g`),
  // OCR (flat snake_case), or a pre-normalized per-100g object. Normalize ALL
  // of them into one canonical flat shape so stage 9 can read actual values.
  const off = raw; // OFF/OCR flat source
  const per100g = raw.per100g || raw.per_100g || null;

  // Open Food Facts native keys (per-100g) commonly end in `_100g`, and some
  // are hyphenated (`energy-kcal_100g`). Normalize those too so the OFF
  // fast-path (which passes raw `nutriments`) still yields real values.
  const offNative = {
    energy_kcal: raw["energy-kcal_100g"] ?? raw["energy-kcal"] ?? raw.energy_kcal ?? null,
    protein_g: raw.proteins_100g ?? raw.proteins ?? raw.protein_g ?? null,
    total_fat_g: raw.fat_100g ?? raw.fat ?? raw.total_fat_g ?? raw.fat_g ?? null,
    saturated_fat_g: raw["saturated-fat_100g"] ?? raw["saturated-fat"] ?? raw.saturated_fat_g ?? null,
    total_carbohydrates_g: raw.carbohydrates_100g ?? raw.carbohydrates ?? raw.total_carbohydrates_g ?? raw.carbohydrates_g ?? null,
    sugars_g: raw.sugars_100g ?? raw.sugars ?? raw.sugars_g ?? null,
    fiber_g: raw.fiber_100g ?? raw.fiber ?? raw.dietary_fiber_g ?? raw.fiber_g ?? null,
    sodium_mg: raw.salt_100g != null
      ? Math.round(raw.salt_100g / 2.5 * 1000)
      : (raw.sodium_100g ?? raw.sodium ?? raw.sodium_mg ?? null),
  };

  const normalized = {
    servingSize: raw.serving_size || raw.servingSize || null,
    servingUnit: raw.serving_unit || raw.servingUnit || "g",
    per100g: per100g || {},
    perServing: raw.per_serving || raw.perServing || {},

    // Canonical values — check per100g first, then flat OFF native keys, then OCR keys.
    energy: per100g?.energy ?? per100g?.calories ?? offNative.energy_kcal ?? off.energy ?? null,
    totalFat: per100g?.total_fat ?? per100g?.fat ?? offNative.total_fat_g ?? off.totalFat ?? null,
    saturatedFat: per100g?.saturated_fat ?? per100g?.saturatedFat ?? offNative.saturated_fat_g ?? off.saturatedFat ?? null,
    transFat: per100g?.trans_fat ?? per100g?.transFat ?? off.trans_fat_g ?? off.transFat ?? null,
    cholesterol: per100g?.cholesterol ?? off.cholesterol_mg ?? off.cholesterol ?? null,
    sodium: per100g?.sodium ?? offNative.sodium_mg ?? off.sodium ?? null,
    totalCarbohydrates: per100g?.total_carbohydrates ?? per100g?.carbohydrates ?? offNative.total_carbohydrates_g ?? off.totalCarbohydrates ?? null,
    dietaryFiber: per100g?.dietary_fiber ?? per100g?.fiber ?? offNative.fiber_g ?? off.dietaryFiber ?? null,
    sugars: per100g?.sugars ?? offNative.sugars_g ?? off.sugars ?? null,
    addedSugars: per100g?.added_sugars ?? per100g?.addedSugars ?? off.added_sugars_g ?? off.addedSugars ?? null,
    protein: per100g?.protein ?? offNative.protein_g ?? off.protein ?? null,
  };

  // Preserve the raw source for transparency/debugging.
  normalized._raw = raw;

  return normalized;
}

module.exports = { process };
