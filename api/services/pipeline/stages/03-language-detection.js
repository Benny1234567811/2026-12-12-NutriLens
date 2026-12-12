/**
 * Stage 3 — Language Detection
 *
 * Detects the primary language of the product label and ingredients.
 * Uses the scan's origin_language field when available; otherwise falls
 * back to heuristic detection from the ingredient text.
 *
 * FUTURE: Replace with ML-based language detection (e.g. fastText, CLD3)
 * for higher accuracy across mixed-language labels.
 */

// Simple heuristic: detect CJK characters vs Latin vs Arabic script
function detectScript(text) {
  if (!text) return "unknown";

  const cjkCount = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
  const arabicCount = (text.match(/[\u0600-\u06ff]/g) || []).length;
  const totalChars = text.replace(/\s/g, "").length;

  if (totalChars === 0) return "unknown";

  const cjkRatio = cjkCount / totalChars;
  const latinRatio = latinCount / totalChars;
  const arabicRatio = arabicCount / totalChars;

  if (cjkRatio > 0.3) return "zh";
  if (arabicRatio > 0.3) return "ar";
  if (latinRatio > 0.3) return "en";
  return "unknown";
}

// Map script to likely specific language
function scriptToLanguage(script, ctx) {
  // Use explicit origin_language from scan if available
  if (ctx.scan.originLanguage) {
    return ctx.scan.originLanguage;
  }

  const mapping = {
    zh: "zh",
    en: "en",
    ar: "ar",
    unknown: "en", // Default fallback
  };

  return mapping[script] || "en";
}

async function process(ctx) {
  const rawText = ctx.ocr?.rawIngredientText || "";
  const productName =
    ctx.scan.productNameZh || ctx.scan.productName || "";

  // Detect script from ingredient text + product name
  const combinedText = `${productName} ${rawText}`;
  const detectedScript = detectScript(combinedText);
  const detectedLanguage = scriptToLanguage(detectedScript, ctx);

  ctx.detectedLanguage = {
    primaryLanguage: detectedLanguage,
    script: detectedScript,
    confidence:
      ctx.scan.originLanguage
        ? 0.95 // High confidence if explicitly set
        : detectedScript === "unknown"
          ? 0.3
          : 0.75, // Heuristic confidence
    source: ctx.scan.originLanguage
      ? "explicit"
      : "heuristic",
    requiresTranslation: detectedLanguage !== "en",
  };

  console.log(
    `[stage:3] Language detected: ${ctx.detectedLanguage.primaryLanguage} ` +
    `(script: ${ctx.detectedLanguage.script}, confidence: ${ctx.detectedLanguage.confidence}, ` +
    `needsTranslation: ${ctx.detectedLanguage.requiresTranslation})`
  );

  return ctx;
}

module.exports = { process };
