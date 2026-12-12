/**
 * Stage 4 — Translation
 *
 * Ensures product and ingredient data is available in English and the user's
 * preferred language. Prioritizes pre-existing translations in the database.
 *
 * FUTURE: Integrate with an AI translation service (e.g. via OpenRouter proxy)
 * for on-demand translation when pre-translated data is unavailable.
 */

function parseLanguages(value) {
  if (Array.isArray(value) && value.length > 0) return value;
  return ["en"];
}

function isChinese(languageId) {
  return languageId === "zh-TW" || languageId === "zh-CN" || languageId === "zh";
}

async function process(ctx) {
  const { ocr, scan } = ctx;
  const preferredLanguages = parseLanguages(ctx.userProfile?.preferredLanguages);
  const primaryLanguage = preferredLanguages[0] || "en";

  // --- Product Name Translation ---
  const productNameTranslations = {
    en: scan.productNameEn || scan.productName || null,
    zh: scan.productNameZh || scan.productName || null,
    original: scan.productName || null,
    display: isChinese(primaryLanguage)
      ? scan.productNameZh || scan.productName || scan.productNameEn || null
      : scan.productNameEn || scan.productName || scan.productNameZh || null,
  };

  // --- Ingredient Translations ---
  const ingredientTranslations = (ocr?.ingredientEntries || []).map((entry) => ({
    id: entry.id,
    original: entry.originalText,
    en: entry.translatedEn || entry.originalText || null,
    zh: entry.translatedZh || entry.originalText || null,
    // Flag entries that lack translations (future AI target)
    missingEn: !entry.translatedEn && !!entry.originalText,
    missingZh: !entry.translatedZh && !!entry.originalText,
  }));

  // Count missing translations
  const missingEnCount = ingredientTranslations.filter((t) => t.missingEn).length;
  const missingZhCount = ingredientTranslations.filter((t) => t.missingZh).length;

  ctx.translations = {
    targetLanguages: preferredLanguages,
    primaryLanguage,
    productName: productNameTranslations,
    ingredients: ingredientTranslations,
    quality: {
      totalIngredients: ingredientTranslations.length,
      enCoverage:
        ingredientTranslations.length > 0
          ? (ingredientTranslations.filter((t) => !t.missingEn).length /
              ingredientTranslations.length) *
            100
          : 100,
      zhCoverage:
        ingredientTranslations.length > 0
          ? (ingredientTranslations.filter((t) => !t.missingZh).length /
              ingredientTranslations.length) *
            100
          : 100,
      missingEnCount,
      missingZhCount,
    },
    // Flag for future AI enhancement
    needsAiTranslation:
      missingEnCount > 0 || missingZhCount > 0,
  };

  console.log(
    `[stage:4] Translation ready — target: ${primaryLanguage}, ` +
    `EN coverage: ${ctx.translations.quality.enCoverage.toFixed(0)}%, ` +
    `ZH coverage: ${ctx.translations.quality.zhCoverage.toFixed(0)}%, ` +
    `missing EN: ${missingEnCount}, missing ZH: ${missingZhCount}`
  );

  return ctx;
}

module.exports = { process };
