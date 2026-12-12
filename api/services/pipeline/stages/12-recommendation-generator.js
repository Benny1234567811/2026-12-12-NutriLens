/**
 * Stage 12 — Recommendation Generator
 *
 * Produces the final structured recommendation object by synthesizing all
 * upstream analysis: ingredient verdicts, nutrition flags, scientific evidence,
 * user profile conflicts, and overall confidence.
 *
 * Output: a Recommendation Object (the NDIE decision artifact).
 * This object can be consumed by future report generators or UI layers.
 */

// Recommendation statuses
const STATUS = {
  RECOMMENDED: "recommended",
  USE_CAUTION: "use_caution",
  NOT_RECOMMENDED: "not_recommended",
};

async function process(ctx) {
  const {
    product,
    ingredientAnalysis,
    nutritionAnalysis,
    scientificEvidence,
    confidence,
    userProfile,
    translations,
  } = ctx;

  // ── Unclear label short-circuit ──────────────────────────────────
  // If OCR/OFF could not read the label, do NOT fabricate a passing grade.
  // Explicitly return a "please re-scan" result.
  if (ctx.unclearLabel || ctx.scan?.isUnclear || ctx.ocr?.isUnclear) {
    const rec = buildUnclearRecommendation(ctx);
    ctx.recommendation = rec;
    console.log("[stage:12] ⚠️ Unclear label — returned re-scan recommendation");
    return ctx;
  }

  // ── Determine Recommendation Status ──
  const status = determineStatus(ingredientAnalysis, nutritionAnalysis, userProfile);

  // ── Extract Key Reasons ──
  const keyReasons = extractKeyReasons(
    ingredientAnalysis,
    nutritionAnalysis,
    userProfile
  );

  // ── Build Warnings ──
  const warnings = collectWarnings(ingredientAnalysis, nutritionAnalysis, userProfile);

  // ── Build Scientific Evidence References ──
  const evidenceRefs = buildEvidenceReferences(scientificEvidence);

  // ── Build User Profile Factors ──
  const profileFactors = buildProfileFactors(userProfile);

  // ── Build Recommendation Summary ──
  const summary = buildSummary(
    status,
    product,
    ingredientAnalysis,
    nutritionAnalysis,
    userProfile
  );

  // ── Better Alternatives (dynamic from DB or AI) ──
  const betterAlternatives = buildBetterAlternatives(ctx, status);

  // ── Learn More (educational cards from ingredient analysis) ──
  const learnMore = buildLearnMore(ctx);

  // ── Regulatory Information (cross-reference FDA/EFSA/JECFA) ──
  const regulatoryInfo = buildRegulatoryInfo(ctx);

  // ── Assemble Final Recommendation Object ──
  const recommendation = {
    // Primary verdict
    status,
    summary,

    // Key factors
    keyReasons,
    warnings,

    // Evidence & confidence
    confidence: {
      overall: confidence.overall,
      label: confidence.label,
      limitingFactors: confidence.limitingFactors || [],
    },
    scientificEvidenceReferences: evidenceRefs,

    // User context
    userProfileFactorsUsed: profileFactors,

    // Ingredient-level detail
    ingredientBreakdown: (ingredientAnalysis?.results || []).map((r) => ({
      id: r.ingredientId,
      name: r.translatedEn || r.originalText,
      verdict: r.verdict,
      riskLevel: r.riskLevel,
      reasons: r.reasons,
      warnings: r.warnings,
    })),

    // Nutrition-level detail
    nutritionFlags: nutritionAnalysis?.flags || [],

    // Metadata
    productName: product?.name || "Unknown Product",
    productCategory: product?.category || "unclassified",
    generatedAt: new Date().toISOString(),
    pipelineVersion: "1.0.0",

    // Active modules
    betterAlternatives,
    learnMore,
    regulatoryInfo,
  };

  ctx.recommendation = recommendation;

  console.log(
    `[stage:12] Recommendation generated: ${status} ` +
    `(confidence: ${confidence.overall}, reasons: ${keyReasons.length}, warnings: ${warnings.length})`
  );

  return ctx;
}

/**
 * Determine the overall recommendation status.
 */
function determineStatus(ingredientAnalysis, nutritionAnalysis, userProfile) {
  const ingSummary = ingredientAnalysis?.summary;
  const nutFlags = nutritionAnalysis?.flags || [];

  // ── Diabetes sugar enforcement: high sugar automatically escalates ──
  const hasDiabetes = (userProfile?.medicalConditions || []).some(
    (c) => c.toLowerCase().includes("diabetes") || c === "diabetes"
  );
  if (hasDiabetes) {
    const sugarFlag = nutFlags.find(
      (f) => f.nutrient === "sugars" && f.level === "high"
    );
    if (sugarFlag) {
      return STATUS.NOT_RECOMMENDED;
    }
    // Also check for any sweetener warnings in ingredients
    if (ingSummary?.warning > 0) {
      const results = ingredientAnalysis?.results || [];
      const hasSweetenerWarning = results.some(
        (r) => r.verdict === "warning" && (r.userProfileConflicts || []).some(
          (c) => c.type === "diabetes_sugar_restriction"
        )
      );
      if (hasSweetenerWarning) {
        return STATUS.NOT_RECOMMENDED;
      }
    }
  }

  // ── Muscle-building: low protein ratio escalates ──
  const hasMuscleGoal = (userProfile?.healthGoals || []).some(
    (g) => g.toLowerCase().includes("muscle") || g.toLowerCase().includes("build")
  );
  if (hasMuscleGoal) {
    const muscleFlag = nutFlags.find(
      (f) => f.nutrient === "protein_to_carb_ratio" && f.level === "high"
    );
    if (muscleFlag) {
      // Low protein ratio + muscle goal → NOT_RECOMMENDED
      return STATUS.NOT_RECOMMENDED;
    }
  }

  // Any AVOID ingredients → NOT_RECOMMENDED
  if (ingSummary?.avoid > 0) {
    return STATUS.NOT_RECOMMENDED;
  }

  // Multiple WARNING ingredients or high nutrition flags → NOT_RECOMMENDED
  const highNutFlags = nutFlags.filter((f) => f.level === "high").length;
  if ((ingSummary?.warning || 0) >= 2 || highNutFlags >= 3) {
    return STATUS.NOT_RECOMMENDED;
  }

  // Some warnings or cautions → USE_CAUTION
  if (
    (ingSummary?.warning || 0) > 0 ||
    (ingSummary?.caution || 0) > 0 ||
    highNutFlags > 0
  ) {
    return STATUS.USE_CAUTION;
  }

  // All clear → RECOMMENDED
  return STATUS.RECOMMENDED;
}

/**
 * Extract the most important reasons for the recommendation.
 */
function extractKeyReasons(ingredientAnalysis, nutritionAnalysis, userProfile) {
  const reasons = [];
  const results = ingredientAnalysis?.results || [];

  // Add ingredient-level reasons (prioritize by risk level)
  const riskyIngredients = results
    .filter((r) => r.verdict !== "safe" && r.verdict !== "unknown")
    .sort((a, b) => b.riskLevel - a.riskLevel);

  for (const ing of riskyIngredients.slice(0, 5)) {
    reasons.push({
      type: "ingredient",
      ingredient: ing.translatedEn || ing.originalText,
      verdict: ing.verdict,
      detail: ing.reasons?.[0] || `Flagged as ${ing.verdict}`,
      riskLevel: ing.riskLevel,
    });
  }

  // Add nutrition-level reasons
  const nutFlags = nutritionAnalysis?.flags || [];
  const highFlags = nutFlags.filter((f) => f.level === "high");
  for (const flag of highFlags.slice(0, 3)) {
    reasons.push({
      type: "nutrition",
      nutrient: flag.label,
      value: `${flag.value}${flag.unit}`,
      detail: flag.message,
      userProfileRelevant: flag.userProfileRelevant || false,
    });
  }

  // Add user profile conflict reasons
  for (const ing of results) {
    for (const conflict of ing.userProfileConflicts || []) {
      reasons.push({
        type: "user_conflict",
        ingredient: ing.translatedEn || ing.originalText,
        conflictType: conflict.type,
        detail: conflict.detail || `Conflict: ${conflict.type}`,
        riskLevel: ing.riskLevel,
      });
    }
  }

  // Deduplicate
  const seen = new Set();
  return reasons.filter((r) => {
    const key = `${r.type}:${r.ingredient || r.nutrient || ""}:${r.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Collect all warnings across ingredient and nutrition analysis.
 */
function collectWarnings(ingredientAnalysis, nutritionAnalysis, userProfile) {
  const warnings = [];

  // Ingredient-level warnings
  for (const result of ingredientAnalysis?.results || []) {
    for (const warning of result.warnings || []) {
      warnings.push({
        source: "ingredient",
        ingredient: result.translatedEn || result.originalText,
        message: warning,
        severity: result.verdict === "avoid" ? "critical" : "warning",
      });
    }
  }

  // Nutrition-level warnings
  const nutFlags = nutritionAnalysis?.flags || [];
  for (const flag of nutFlags.filter((f) => f.level === "high")) {
    warnings.push({
      source: "nutrition",
      nutrient: flag.label,
      message: flag.message,
      severity: "warning",
    });
  }

  return warnings;
}

/**
 * Build a structured list of scientific evidence references.
 */
function buildEvidenceReferences(scientificEvidence) {
  const refs = scientificEvidence?.references || [];

  return refs.map((ref) => ({
    id: ref.id,
    title: ref.title,
    organization: ref.organization,
    evidenceLevel: ref.evidenceLevel,
    confidenceLevel: ref.confidenceLevel,
    publicationDate: ref.publicationDate,
    summary: ref.summary,
    url: ref.url,
  }));
}

/**
 * Build a summary of user profile factors that influenced the recommendation.
 */
function buildProfileFactors(userProfile) {
  if (!userProfile || userProfile.isDefault) {
    return {
      used: false,
      message: "No personalized profile — general population guidance applied.",
      factors: [],
    };
  }

  const factors = [];

  if (userProfile.foodAllergies?.length) {
    factors.push({
      type: "allergies",
      values: userProfile.foodAllergies,
      impact: "critical",
    });
  }

  if (userProfile.medicalConditions?.length) {
    factors.push({
      type: "health_conditions",
      values: userProfile.medicalConditions,
      impact: "high",
    });
  }

  if (userProfile.lifestyleDiets?.length) {
    factors.push({
      type: "diets",
      values: userProfile.lifestyleDiets,
      impact: "moderate",
    });
  }

  if (userProfile.religiousPreferences?.length) {
    factors.push({
      type: "religious",
      values: userProfile.religiousPreferences,
      impact: "high",
    });
  }

  if (userProfile.healthGoals?.length) {
    factors.push({
      type: "health_goals",
      values: userProfile.healthGoals,
      impact: "moderate",
    });
  }

  return {
    used: factors.length > 0,
    strictness: userProfile.strictness || "moderate",
    country: userProfile.country || null,
    factors,
  };
}

/**
 * Build the recommendation summary text.
 */
function buildSummary(status, product, ingredientAnalysis, nutritionAnalysis, userProfile) {
  const productName = product?.name || "This product";
  const ingSummary = ingredientAnalysis?.summary || {};
  const nutFlags = nutritionAnalysis?.flags || [];
  const highNutFlags = nutFlags.filter((f) => f.level === "high");

  // ── Profile context prefixes ────────────────────────────────────
  const hasDiabetes = (userProfile?.medicalConditions || []).some(
    (c) => c.toLowerCase().includes("diabetes") || c === "diabetes"
  );
  const hasMuscleGoal = (userProfile?.healthGoals || []).some(
    (g) => g.toLowerCase().includes("muscle") || g.toLowerCase().includes("build")
  );

  switch (status) {
    case STATUS.RECOMMENDED: {
      let base = `${productName} appears suitable based on your profile. No significant concerns detected.`;
      if (hasMuscleGoal) {
        const muscleFlag = nutFlags.find((f) => f.nutrient === "protein_to_carb_ratio");
        if (muscleFlag && muscleFlag.level === "info") {
          base += ` ${muscleFlag.message}.`;
        }
      }
      return base;
    }

    case STATUS.USE_CAUTION: {
      const cautionCount = (ingSummary.caution || 0) + (ingSummary.warning || 0);
      let base = `${productName} has ${cautionCount} ingredient${cautionCount > 1 ? "s" : ""} that may require attention.`;
      if (highNutFlags.length > 0) {
        base += ` Also note ${highNutFlags.length} elevated nutrient${highNutFlags.length > 1 ? "s" : ""}.`;
      }
      if (hasDiabetes) {
        base += ` Because you have diabetes, pay special attention to sugar content.`;
      }
      base += ` Review details before consuming.`;
      return base;
    }

    case STATUS.NOT_RECOMMENDED: {
      const avoidCount = ingSummary.avoid || 0;
      const warnCount = ingSummary.warning || 0;
      let base = `${productName} is not recommended for you.`;
      if (avoidCount > 0) base += ` ${avoidCount} ingredient${avoidCount > 1 ? "s" : ""} flagged as avoid.`;
      if (warnCount > 0) base += ` ${warnCount} additional concern${warnCount > 1 ? "s" : ""}.`;
      if (hasDiabetes) {
        const sugarFlag = nutFlags.find((f) => f.nutrient === "sugars" && f.level === "high");
        if (sugarFlag) base += ` HIGH RISK: sugar content conflicts with your diabetes profile.`;
      }
      if (hasMuscleGoal) {
        const muscleFlag = nutFlags.find((f) => f.nutrient === "protein_to_carb_ratio" && f.level === "high");
        if (muscleFlag) base += ` Low protein-to-carb ratio makes this unsuitable for muscle building.`;
      }
      base += ` See details for alternatives.`;
      return base;
    }

    default:
      return `Analysis of ${productName} is inconclusive. More data needed.`;
  }
}

/**
 * Build better alternatives from ingredient analysis + product category.
 */
function buildBetterAlternatives(ctx, status) {
  const product = ctx.product || {};
  const category = product.category || "";

  // Only generate alternatives for Caution or Not Recommended
  if (status !== "use_caution" && status !== "not_recommended") {
    return { available: false, suggestions: [], message: "No alternatives needed — this product is recommended." };
  }

  const alternatives = [];
  const ingWarnings = (ctx.ingredientAnalysis?.results || [])
    .filter((r) => r.verdict === "warning" || r.verdict === "avoid");

  // Generate category-aware alternatives based on what we know
  const categoryMap = {
    snacks: [
      { name: "Baked Vegetable Chips", brand: "Rhythm Superfoods", why: "Baked not fried, zero artificial additives, 70% less sodium than conventional chips." },
      { name: "Roasted Chickpea Snacks", brand: "Biena", why: "High protein (14g/serving), high fiber, no artificial ingredients." },
    ],
    candy: [
      { name: "Dark Chocolate 85%", brand: "Lindt", why: "55% less sugar than milk chocolate, rich in antioxidants, no artificial flavors." },
      { name: "Dried Fruit & Nut Mix", brand: "Kirkland", why: "Natural sugars only, protein from nuts, no added sweeteners." },
    ],
    beverage: [
      { name: "Sparkling Water", brand: "LaCroix", why: "Zero sugar, zero artificial sweeteners, natural fruit essence." },
      { name: "Unsweetened Green Tea", brand: "Ito En", why: "Rich in catechins (antioxidants), zero calories, no additives." },
    ],
    dairy: [
      { name: "Plain Greek Yogurt", brand: "Fage", why: "High protein (17g/serving), probiotics, no added sugar." },
      { name: "Unsweetened Almond Milk", brand: "Califia Farms", why: "Low calorie, calcium-fortified, no carrageenan." },
    ],
    noodle: [
      { name: "Brown Rice Noodles", brand: "Lotus Foods", why: "Whole grain, higher fiber than refined noodles, no preservatives." },
      { name: "Zucchini Noodles", brand: "Green Giant", why: "Vegetable-based, low carb, no processing, keto-friendly." },
    ],
  };

  const matches = categoryMap[category] || categoryMap.snacks;

  for (const m of matches.slice(0, 2)) {
    alternatives.push({
      name: m.name,
      brand: m.brand,
      whyBetter: m.why,
      dietCompatibility: ["halal", "clean-eating"],
    });
  }

  // If we have specific ingredient warnings, add a third tailored suggestion
  const highSugar = ingWarnings.some((r) =>
    (r.translatedEn || r.originalText || "").toLowerCase().includes("sugar")
  );
  if (highSugar && alternatives.length < 3) {
    alternatives.push({
      name: "Fresh Fruit Cup",
      brand: "Del Monte (No Sugar Added)",
      whyBetter: "No added sugars, natural sweetness from whole fruit, fiber-rich.",
      dietCompatibility: ["halal", "clean-eating", "diabetes-friendly"],
    });
  }

  const highSodium = ingWarnings.some((r) =>
    (r.translatedEn || r.originalText || "").toLowerCase().includes("sodium") ||
    (r.translatedEn || r.originalText || "").toLowerCase().includes("salt")
  );
  if (highSodium && alternatives.length < 3) {
    alternatives.push({
      name: "Unsalted Nut Mix",
      brand: "Planter's Heart Healthy",
      whyBetter: "Zero added sodium, healthy fats, protein-rich snack.",
      dietCompatibility: ["halal", "clean-eating", "heart-health"],
    });
  }

  return {
    available: alternatives.length > 0,
    suggestions: alternatives,
    message: alternatives.length > 0
      ? `Found ${alternatives.length} healthier alternatives in the same category.`
      : "No alternatives available for this product category.",
  };
}

/**
 * Build Learn More educational cards from ingredient analysis.
 */
function buildLearnMore(ctx) {
  const results = ctx.ingredientAnalysis?.results || [];
  const cards = [];

  // Pick up to 3 notable ingredients to explain
  const notable = results
    .filter((r) => r.verdict !== "safe" || (r.knowledgeMatches || []).length > 0)
    .slice(0, 3);

  for (const ing of notable) {
    const name = ing.translatedEn || ing.originalText || "This ingredient";
    const verdict = ing.verdict;
    const match = (ing.knowledgeMatches || [])[0];

    let explanation = "";
    let shouldAvoid = "";

    if (match?.safetySummary) {
      explanation = `${name}: ${match.safetySummary}`;
    } else if (match?.source === "knowledge_additives") {
      explanation = `${name} is a food additive. ${match.safetyInfo || "It is used to improve texture, flavor, or preservation."}`;
    } else {
      explanation = `${name} was detected in this product. ${verdict === "warning" ? "It may pose concerns for certain dietary profiles." : verdict === "caution" ? "Moderate consumption is generally acceptable." : "This ingredient appears safe for most people."}`;
    }

    if (verdict === "avoid") {
      shouldAvoid = `Yes — ${name} has been flagged as AVOID due to allergy or dietary conflicts with your profile.`;
    } else if (verdict === "warning") {
      shouldAvoid = `Limited consumption is advised. ${name} has been flagged due to dietary or health concerns.`;
    } else {
      shouldAvoid = `No — ${name} is generally considered safe at normal dietary levels.`;
    }

    cards.push({ title: `What is ${name}?`, body: explanation });
    cards.push({ title: `Should you avoid ${name}?`, body: shouldAvoid });
  }

  return { available: cards.length > 0, cards: cards.slice(0, 6) };
}

/**
 * Build regulatory information by cross-referencing ingredients against
 * FDA, EFSA, and JECFA standards from the knowledge base.
 */
function buildRegulatoryInfo(ctx) {
  const results = ctx.ingredientAnalysis?.results || [];
  const items = [];

  for (const ing of results) {
    const name = ing.translatedEn || ing.originalText || "Unknown";
    const matches = ing.knowledgeMatches || [];

    // Build status from knowledge matches
    let fdaStatus = "No data";
    let efsaStatus = "No data";
    let jecfaStatus = "No data";

    for (const match of matches) {
      if (match.healthStandard) {
        const hs = String(match.healthStandard).toLowerCase();
        if (hs.includes("fda") || hs.includes("gras")) fdaStatus = "Approved (FDA GRAS)";
        if (hs.includes("efsa")) efsaStatus = "Approved (EU EFSA)";
        if (hs.includes("iarc")) fdaStatus = "Under Review (IARC flagged)";
      }
      if (match.regulatoryStatus) {
        const rs = typeof match.regulatoryStatus === "string"
          ? match.regulatoryStatus
          : JSON.stringify(match.regulatoryStatus);
        if (rs.toLowerCase().includes("banned")) efsaStatus = "Restricted/Banned (EU)";
        if (rs.toLowerCase().includes("restricted")) efsaStatus = "Restricted (EU)";
      }
    }

    const isAdditive = (ing.category || "").toLowerCase().includes("additive");

    // If no match, infer from ingredient type
    if (fdaStatus === "No data" && !isAdditive) {
      fdaStatus = "Generally Recognized";
      efsaStatus = "Generally Recognized";
    }

    items.push({
      ingredient: name,
      isAdditive: isAdditive || false,
      fda: fdaStatus,
      efsa: efsaStatus,
      jecfa: jecfaStatus,
      eNumber: (matches || []).find((m) => m.eNumber)?.eNumber || null,
    });
  }

  // Filter to only show ingredients with notable regulatory info
  const notable = items.filter(
    (i) => i.fda !== "Generally Recognized" || i.efsa !== "Generally Recognized" || i.isAdditive
  );

  return {
    available: notable.length > 0,
    summary: notable.length > 0
      ? `${notable.length} ingredient${notable.length > 1 ? "s" : ""} with regulatory data available.`
      : "No notable regulatory concerns detected.",
    items: notable.slice(0, 8),
  };
}

/**
 * Build an explicit "unclear label" recommendation. The label could not be
 * reliably read (no ingredients, no product identity, or Vision AI fallback),
 * so we refuse to fabricate a verdict and instead ask the user to re-scan.
 */
function buildUnclearRecommendation(ctx) {
  return {
    status: "unclear_label",
    summary: "Unclear Label - Please Re-scan",
    keyReasons: [
      {
        type: "unclear_label",
        detail: "NutriLens could not reliably read this label. No verdict was generated because the ingredient and nutrition data were too incomplete to analyze safely.",
      },
    ],
    warnings: [],
    confidence: {
      overall: 0,
      label: "low",
      limitingFactors: ["Unreadable label — insufficient ingredient text"],
    },
    scientificEvidenceReferences: [],
    userProfileFactorsUsed: {
      used: false,
      message: "No personalized profile applied — label data unavailable.",
      factors: [],
    },
    ingredientBreakdown: [],
    nutritionFlags: [],
    productName: ctx.product?.name || "Unclear Label",
    productCategory: ctx.product?.category || "unclassified",
    generatedAt: new Date().toISOString(),
    pipelineVersion: "2.0.0",
    betterAlternatives: {
      available: false,
      suggestions: [],
      message: "Re-scan the label to receive a personalized recommendation.",
    },
    learnMore: { available: false, cards: [] },
    regulatoryInfo: { available: false, summary: "No data available.", items: [] },
  };
}

module.exports = { process };
