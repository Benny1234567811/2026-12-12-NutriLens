/**
 * Stage 9 — Nutrition Facts Analysis
 *
 * Analyzes nutritional values against the knowledge_nutrition reference
 * table and the user's health profile. Flags nutrients that exceed
 * recommended thresholds based on the user's medical conditions and goals.
 */

const db = require("../../db");

async function process(ctx) {
  const { productData, userProfile } = ctx;
  const nutritionFacts = productData?.nutritionFacts;

  if (!nutritionFacts) {
    ctx.nutritionAnalysis = {
      available: false,
      flags: [],
      summary: "No nutrition facts data available for this product.",
    };
    console.log("[stage:9] No nutrition facts to analyze");
    return ctx;
  }

  // Load nutrition knowledge base
  let nutritionKB = [];
  try {
    nutritionKB = await db.findAll("knowledge_nutrition");
  } catch (err) {
    console.warn("[stage:9] Nutrition KB fetch failed:", err.message);
  }

  // Load health condition guidance
  let healthConditions = [];
  try {
    healthConditions = await db.findAll("knowledge_health_conditions");
  } catch (err) {
    console.warn("[stage:9] Health conditions fetch failed:", err.message);
  }

  // Analyze each nutrient against thresholds
  const flags = analyzeNutrients(nutritionFacts, nutritionKB, userProfile, healthConditions);

  // ── Diabetes: enforce aggressive sugar threshold ──────────────────
  const hasDiabetes = (userProfile?.medicalConditions || []).some(
    (c) => c.toLowerCase().includes("diabetes") || c === "diabetes"
  );
  if (hasDiabetes) {
    const sugarsG = nutritionFacts.sugars ?? nutritionFacts.per100g?.sugars ?? null;

    // Check product category for candy/gummy/sweets
    const productCat = (ctx?.product?.category || ctx?.productData?.product?.category || "").toLowerCase();
    const isCandyCategory =
      productCat.includes("candy") || productCat.includes("gummy") ||
      productCat.includes("sweets") || productCat.includes("confectionery") ||
      productCat.includes("chocolate") || productCat.includes("snack") ||
      productCat.includes("snacks");

    if (isCandyCategory || (sugarsG !== null && sugarsG > 5)) {
      // Find or create a sugar flag
      let sugarFlag = flags.find((f) => f.nutrient === "sugars");
      if (!sugarFlag) {
        sugarFlag = {
          nutrient: "sugars", label: "Sugars", value: sugarsG ?? 0, unit: "g",
          level: "info", message: sugarsG !== null ? `Sugars: ${sugarsG}g per 100g` : `Candy/sweets category detected`,
          userProfileRelevant: false,
        };
        flags.push(sugarFlag);
      }
      sugarFlag.level = "high";
      sugarFlag.userProfileRelevant = true;
      sugarFlag.healthCondition = "diabetes";
      sugarFlag.conditionGuidance =
        isCandyCategory
          ? `HIGH RISK: This ${productCat || "product"} is a candy/sweets item — dangerous for Diabetic profile.`
          : `HIGH RISK — Sugar (${sugarsG}g/100g) — may cause blood glucose spike for diabetes`;
      sugarFlag.message =
        isCandyCategory
          ? `HIGH RISK: ${productCat || "Candy/sweets"} — High Sugar Content dangerous for Diabetic profile.`
          : `HIGH RISK — Sugar (${sugarsG}g/100g) — may cause blood glucose spike for diabetes`;
    }
  }

  // ── Muscle Building: evaluate protein-to-carb ratio ──────────────
  const hasMuscleGoal = (userProfile?.healthGoals || []).some(
    (g) => g.toLowerCase().includes("muscle") || g.toLowerCase().includes("build") || g === "muscle-building"
  );
  if (hasMuscleGoal) {
    const proteinG = nutritionFacts.protein ?? nutritionFacts.per100g?.protein ?? 0;
    const carbsG = nutritionFacts.totalCarbohydrates ?? nutritionFacts.per100g?.totalCarbohydrates ?? nutritionFacts.per100g?.carbohydrates ?? 1;
    const ratio = proteinG / Math.max(carbsG, 1);

    const muscleFlag = {
      nutrient: "protein_to_carb_ratio",
      label: "Protein-to-Carb Ratio",
      value: Math.round(ratio * 100) / 100,
      unit: ":1",
      level: ratio >= 0.5 ? "info" : ratio >= 0.25 ? "medium" : "high",
      message: ratio >= 0.5
        ? `Good protein-to-carb ratio (${ratio.toFixed(2)}:1) — supports muscle building`
        : ratio >= 0.25
          ? `Moderate protein-to-carb ratio (${ratio.toFixed(2)}:1) — could be higher for muscle building`
          : `Low protein-to-carb ratio (${ratio.toFixed(2)}:1) — not optimal for muscle building goals`,
      userProfileRelevant: true,
      healthGoal: "muscle-building",
      muscleGuidance: `For muscle building, aim for products with protein:carb ratio > 0.5:1. Current: ${ratio.toFixed(2)}:1.`,
    };
    flags.push(muscleFlag);
  }

  // Generate a summary
  const highFlags = flags.filter((f) => f.level === "high");
  const mediumFlags = flags.filter((f) => f.level === "medium");
  const lowFlags = flags.filter((f) => f.level === "low");

  ctx.nutritionAnalysis = {
    available: true,
    flags,
    summary: buildSummary(flags),
    counts: {
      total: flags.length,
      high: highFlags.length,
      medium: mediumFlags.length,
      low: lowFlags.length,
    },
    userProfileRelevant: flags.filter((f) => f.userProfileRelevant),
  };

  console.log(
    `[stage:9] Nutrition analysis: ${flags.length} flags ` +
    `(${highFlags.length}H / ${mediumFlags.length}M / ${lowFlags.length}L)`
  );

  return ctx;
}

/**
 * Analyze each nutrition fact against knowledge base thresholds.
 */
function analyzeNutrients(nutritionFacts, nutritionKB, userProfile, healthConditions) {
  const flags = [];
  const per100g = nutritionFacts.per100g || {};

  // Map of nutrient fields to analyze
  const nutrientMap = [
    { key: "energy", label: "Energy", unit: "kcal" },
    { key: "totalFat", label: "Total Fat", unit: "g" },
    { key: "saturatedFat", label: "Saturated Fat", unit: "g" },
    { key: "transFat", label: "Trans Fat", unit: "g" },
    { key: "cholesterol", label: "Cholesterol", unit: "mg" },
    { key: "sodium", label: "Sodium", unit: "mg" },
    { key: "totalCarbohydrates", label: "Carbohydrates", unit: "g" },
    { key: "dietaryFiber", label: "Dietary Fiber", unit: "g" },
    { key: "sugars", label: "Sugars", unit: "g" },
    { key: "addedSugars", label: "Added Sugars", unit: "g" },
    { key: "protein", label: "Protein", unit: "g" },
  ];

  for (const { key, label, unit } of nutrientMap) {
    const value = nutritionFacts[key];
    if (value === null || value === undefined) continue;

    // Find matching KB entries for this nutrient
    const kbEntries = nutritionKB.filter((kb) => {
      const slug = kb.nutrient_slug || "";
      return (
        slug.includes(key.toLowerCase()) ||
        (kb.nutrient_name || "").toLowerCase().includes(label.toLowerCase())
      );
    });

    // Check thresholds
    for (const kb of kbEntries) {
      const flag = evaluateNutrientThreshold(
        key, label, value, unit, kb, userProfile, healthConditions
      );
      if (flag) flags.push(flag);
    }

    // If no KB match, still include the raw value for reference
    if (kbEntries.length === 0 && value > 0) {
      flags.push({
        nutrient: key,
        label,
        value,
        unit,
        level: "info",
        message: `${label}: ${value}${unit} per 100g`,
        userProfileRelevant: false,
      });
    }
  }

  // Check for user health condition-specific concerns
  if (userProfile?.medicalConditions?.length && healthConditions.length) {
    for (const condition of userProfile.medicalConditions) {
      const hcRecord = healthConditions.find(
        (h) =>
          (h.condition_name || "").toLowerCase() === condition.toLowerCase() ||
          (h.condition_id || "").toLowerCase() === condition.toLowerCase()
      );

      if (hcRecord?.nutrients_to_watch_json) {
        const watchNutrients = hcRecord.nutrients_to_watch_json;
        for (const [nutrientKey, guidance] of Object.entries(watchNutrients)) {
          const matchingFlag = flags.find((f) =>
            f.nutrient?.toLowerCase().includes(nutrientKey.toLowerCase())
          );
          if (matchingFlag) {
            matchingFlag.userProfileRelevant = true;
            matchingFlag.healthCondition = condition;
            matchingFlag.conditionGuidance = guidance;
            if (matchingFlag.level === "info") {
              matchingFlag.level = "medium";
            }
          }
        }
      }
    }
  }

  return flags;
}

/**
 * Evaluate a single nutrient value against knowledge base thresholds.
 */
function evaluateNutrientThreshold(
  key, label, value, unit, kb, userProfile, healthConditions
) {
  const flag = {
    nutrient: key,
    label,
    value,
    unit,
    level: "info",
    message: `${label}: ${value}${unit} per 100g`,
    userProfileRelevant: false,
    threshold: null,
    guidance: kb.guidance_en || null,
  };

  // Check high threshold
  if (kb.is_flagged_high && kb.high_threshold_per_100g != null) {
    if (value > kb.high_threshold_per_100g) {
      flag.level = "high";
      flag.threshold = kb.high_threshold_per_100g;
      flag.message = `HIGH ${label}: ${value}${unit} (threshold: >${kb.high_threshold_per_100g}${unit})`;
    }
  }

  // Check low threshold (for beneficial nutrients like fiber, protein)
  if (kb.is_flagged_low && kb.low_threshold_per_100g != null) {
    if (value < kb.low_threshold_per_100g) {
      flag.level = flag.level === "high" ? "high" : "low";
      flag.threshold = kb.low_threshold_per_100g;
      flag.message = `LOW ${label}: ${value}${unit} (threshold: <${kb.low_threshold_per_100g}${unit})`;
    }
  }

  return flag;
}

/**
 * Build a human-readable summary of nutrition analysis.
 */
function buildSummary(flags) {
  const high = flags.filter((f) => f.level === "high");
  const low = flags.filter((f) => f.level === "low");

  if (high.length === 0 && low.length === 0) {
    return "Nutritional values appear within normal ranges.";
  }

  const parts = [];
  if (high.length > 0) {
    parts.push(
      `${high.length} nutrient${high.length > 1 ? "s" : ""} exceed recommended levels`
    );
  }
  if (low.length > 0) {
    parts.push(
      `${low.length} nutrient${low.length > 1 ? "s" : ""} below recommended levels`
    );
  }

  return parts.join("; ") + ".";
}

module.exports = { process };
