/**
 * Stage 11 — Confidence Engine
 *
 * Computes confidence scores for each pipeline stage and produces an
 * overall recommendation confidence level. Weights each stage based on
 * its importance to the final recommendation.
 *
 * Confidence is measured on a 0.0–1.0 scale and mapped to labels:
 *   high (≥0.8), medium (≥0.5), low (<0.5)
 */

// Stage weights — how much each stage contributes to overall confidence
const STAGE_WEIGHTS = {
  scanInput: 0.05,
  ocrProcessing: 0.08,
  languageDetection: 0.04,
  translation: 0.16,
  productRecognition: 0.10,
  userProfile: 0.06,
  productData: 0.04,
  ingredientAnalysis: 0.22,
  nutritionAnalysis: 0.12,
  scientificEvidence: 0.08,
  // recommendationGenerator is the output — not weighted
};

async function process(ctx) {
  const stageConfidences = {};

  // Stage 1: Scan Input — always high if scan exists
  stageConfidences.scanInput = ctx.scan ? 1.0 : 0.0;

  // Stage 2: OCR Processing — based on ingredient data quality
  stageConfidences.ocrProcessing = computeOcrConfidence(ctx);

  // Stage 3: Language Detection
  stageConfidences.languageDetection =
    ctx.detectedLanguage?.confidence ?? 0.0;

  // Stage 4: Translation — based on coverage
  stageConfidences.translation = computeTranslationConfidence(ctx);

  // Stage 5: Product Recognition
  stageConfidences.productRecognition =
    ctx.product?.recognition?.confidence ?? 0.0;

  // Stage 6: User Profile — high if profile exists, lower for defaults
  stageConfidences.userProfile = ctx.userProfile?.isDefault ? 0.4 : 0.9;

  // Stage 7: Product Data — based on data completeness
  stageConfidences.productData = computeProductDataConfidence(ctx);

  // Stage 8: Ingredient Analysis — based on knowledge match rate
  stageConfidences.ingredientAnalysis = computeIngredientConfidence(ctx);

  // Stage 9: Nutrition Analysis — based on data availability
  stageConfidences.nutritionAnalysis = ctx.nutritionAnalysis?.available
    ? 0.85
    : 0.3;

  // Stage 10: Scientific Evidence — based on evidence count & quality
  stageConfidences.scientificEvidence = computeEvidenceConfidence(ctx);

  // Compute weighted overall confidence
  let overallConfidence = 0;
  let totalWeight = 0;

  for (const [stage, confidence] of Object.entries(stageConfidences)) {
    const weight = STAGE_WEIGHTS[stage] || 0;
    overallConfidence += confidence * weight;
    totalWeight += weight;
  }

  overallConfidence = totalWeight > 0
    ? overallConfidence / totalWeight
    : 0.5;

  // Map to label
  const label =
    overallConfidence >= 0.8
      ? "high"
      : overallConfidence >= 0.5
        ? "medium"
        : "low";

  ctx.confidence = {
    overall: Math.round(overallConfidence * 100) / 100,
    label,
    stages: stageConfidences,
    // Identify weakest stages for transparency
    weakestStages: Object.entries(stageConfidences)
      .filter(([, v]) => v < 0.5)
      .map(([stage]) => stage),
    // Factors that reduce confidence
    limitingFactors: buildLimitingFactors(stageConfidences),
  };

  console.log(
    `[stage:11] Confidence: ${ctx.confidence.overall} (${label}) — ` +
    `weakest: [${ctx.confidence.weakestStages.join(", ") || "none"}]`
  );

  return ctx;
}

function computeOcrConfidence(ctx) {
  const ocr = ctx.ocr;
  if (!ocr) return 0.0;
  if (ocr.source === "database" && ocr.ingredientEntries?.length > 0) return 0.85;
  if (ocr.source === "database" && ocr.ingredientEntries?.length === 0) return 0.3;
  return ocr.confidence ?? 0.0;
}

function computeTranslationConfidence(ctx) {
  const quality = ctx.translations?.quality;
  if (!quality) return 0.0;
  if (quality.totalIngredients === 0) return 1.0; // Nothing to translate
  const enCov = quality.enCoverage / 100;
  const zhCov = quality.zhCoverage / 100;
  return (enCov + zhCov) / 2;
}

function computeProductDataConfidence(ctx) {
  const pd = ctx.productData;
  if (!pd) return 0.0;
  let score = 0.5;
  if (pd.hasIngredients) score += 0.25;
  if (pd.hasNutritionFacts) score += 0.25;
  return Math.min(score, 1.0);
}

function computeIngredientConfidence(ctx) {
  const analysis = ctx.ingredientAnalysis;
  if (!analysis?.results?.length) return 0.3;

  const total = analysis.results.length;
  const matched = analysis.results.filter(
    (r) => r.knowledgeMatches?.length > 0
  ).length;

  return total > 0 ? matched / total : 0.3;
}

function computeEvidenceConfidence(ctx) {
  const evidence = ctx.scientificEvidence;
  if (!evidence?.references?.length) return 0.2;

  const strong = evidence.evidenceLevels?.strong || 0;
  const moderate = evidence.evidenceLevels?.moderate || 0;
  const total = evidence.count;

  if (total === 0) return 0.2;

  // Strong evidence contributes more
  return Math.min((strong * 1.0 + moderate * 0.7 + (total - strong - moderate) * 0.4) / total, 1.0);
}

function buildLimitingFactors(stageConfidences) {
  const factors = [];

  if ((stageConfidences.ocrProcessing || 0) < 0.5) {
    factors.push("Limited ingredient text data");
  }
  if ((stageConfidences.translation || 0) < 0.5) {
    factors.push("Incomplete translations");
  }
  if ((stageConfidences.productRecognition || 0) < 0.5) {
    factors.push("Uncertain product identification");
  }
  if ((stageConfidences.ingredientAnalysis || 0) < 0.5) {
    factors.push("Low ingredient knowledge base coverage");
  }
  if ((stageConfidences.scientificEvidence || 0) < 0.3) {
    factors.push("Limited scientific evidence available");
  }
  if ((stageConfidences.userProfile || 0) < 0.5) {
    factors.push("No personalized user profile");
  }

  return factors;
}

module.exports = { process };
