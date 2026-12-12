/**
 * Stage 8 — Ingredient Analysis
 *
 * Analyzes every ingredient against the knowledge base and user profile.
 * Cross-references: knowledge_ingredients, knowledge_additives,
 * knowledge_allergens, knowledge_dietary_rules, and user profile preferences.
 *
 * Produces per-ingredient verdicts with risk levels and explanations.
 * This is the most intelligence-heavy stage in the pipeline.
 */

const db = require("../../db");

// Verdict categories
const VERDICT = {
  SAFE: "safe",
  CAUTION: "caution",
  WARNING: "warning",
  AVOID: "avoid",
  UNKNOWN: "unknown",
};

async function process(ctx) {
  const { productData, userProfile } = ctx;
  const ingredients = productData?.ingredients || [];

  if (ingredients.length === 0) {
    ctx.ingredientAnalysis = {
      results: [],
      summary: {
        total: 0,
        safe: 0,
        caution: 0,
        warning: 0,
        avoid: 0,
        unknown: 0,
      },
    };
    console.log("[stage:8] No ingredients to analyze");
    return ctx;
  }

  // Pre-fetch knowledge base data for all ingredients
  const knowledgeBase = await loadKnowledgeBase(ingredients);

  // Analyze each ingredient
  const results = await Promise.all(
    ingredients.map((ing) => analyzeIngredient(ing, knowledgeBase, userProfile))
  );

  // Build summary
  const summary = {
    total: results.length,
    safe: results.filter((r) => r.verdict === VERDICT.SAFE).length,
    caution: results.filter((r) => r.verdict === VERDICT.CAUTION).length,
    warning: results.filter((r) => r.verdict === VERDICT.WARNING).length,
    avoid: results.filter((r) => r.verdict === VERDICT.AVOID).length,
    unknown: results.filter((r) => r.verdict === VERDICT.UNKNOWN).length,
  };

  ctx.ingredientAnalysis = { results, summary };

  console.log(
    `[stage:8] Ingredient analysis complete: ` +
    `${summary.safe}S / ${summary.caution}C / ${summary.warning}W / ${summary.avoid}A / ${summary.unknown}U`
  );

  return ctx;
}

/**
 * Load relevant knowledge base records for all ingredients.
 * Uses a batched approach to minimize database round-trips.
 */
async function loadKnowledgeBase(ingredients) {
  const allIngredientNames = [
    ...new Set(
      ingredients
        .map((i) => i.translatedEn || i.originalText)
        .filter(Boolean)
    ),
  ];

  const kb = {
    ingredients: [],
    additives: [],
    allergens: [],
    dietaryRules: [],
  };

  try {
    // Fetch all knowledge records
    const [kbIngredients, kbAdditives, kbAllergens, kbDiets] = await Promise.all([
      db.findAll("knowledge_ingredients"),
      db.findAll("knowledge_additives"),
      db.findAll("knowledge_allergens"),
      db.findAll("knowledge_dietary_rules"),
    ]);

    kb.ingredients = kbIngredients || [];
    kb.additives = kbAdditives || [];
    kb.allergens = kbAllergens || [];
    kb.dietaryRules = kbDiets || [];
  } catch (err) {
    console.warn("[stage:8] Knowledge base fetch partial:", err.message);
  }

  return kb;
}

/**
 * Analyze a single ingredient against the knowledge base and user profile.
 */
async function analyzeIngredient(ingredient, kb, userProfile) {
  const name = (ingredient.translatedEn || ingredient.originalText || "").toLowerCase();
  const result = {
    ingredientId: ingredient.id,
    originalText: ingredient.originalText,
    translatedEn: ingredient.translatedEn,
    verdict: VERDICT.UNKNOWN,
    riskLevel: 0, // 0-10 scale
    reasons: [],
    knowledgeMatches: [],
    userProfileConflicts: [],
    warnings: [],
  };

  // 1. Match against knowledge_ingredients
  const ingMatch = fuzzyMatchKnowledge(name, kb.ingredients, "name");
  if (ingMatch) {
    result.knowledgeMatches.push({
      source: "knowledge_ingredients",
      id: ingMatch.id,
      name: ingMatch.name,
      category: ingMatch.category,
      evidenceLevel: ingMatch.evidence_level,
      confidenceLevel: ingMatch.confidence_level,
      safetySummary: ingMatch.safety_summary_en,
    });

    // Elevate risk based on evidence level
    if (ingMatch.evidence_level === "strong" && ingMatch.confidence_level === "high") {
      result.riskLevel += 2;
      result.reasons.push(`Strong evidence of concern for ${ingMatch.name}`);
    }

    // Check health considerations against user profile
    const healthCons = ingMatch.health_considerations_json;
    if (healthCons && userProfile?.medicalConditions?.length) {
      // Convert array format to object map (seed data stores as array)
      const healthConsMap = Array.isArray(healthCons)
        ? Object.fromEntries(healthCons.map((h) => [h.condition, h]))
        : healthCons;
      for (const condition of userProfile.medicalConditions) {
        if (healthConsMap[condition]) {
          result.userProfileConflicts.push({
            type: "health_condition",
            condition,
            detail: healthConsMap[condition],
          });
          result.riskLevel += 3;
          result.reasons.push(`Health concern: may affect ${condition}`);
        }
      }
    }

    // Check allergy info
    const allergyInfo = ingMatch.allergy_info_json;
    if (allergyInfo && userProfile?.foodAllergies?.length) {
      for (const allergy of userProfile.foodAllergies) {
        if (allergyInfo[allergy] || allergyInfo.allergens?.includes?.(allergy)) {
          result.userProfileConflicts.push({
            type: "allergy",
            allergen: allergy,
            detail: allergyInfo[allergy] || "Known allergen",
          });
          result.riskLevel = Math.max(result.riskLevel, 8);
          result.verdict = VERDICT.AVOID;
          result.warnings.push(`ALLERGY WARNING: Contains ${allergy}`);
        }
      }
    }

    // Dietary compatibility
    const dietCompat = ingMatch.dietary_compatibility_json;
    if (dietCompat && userProfile?.lifestyleDiets?.length) {
      for (const diet of userProfile.lifestyleDiets) {
        if (dietCompat[diet] === "incompatible" || dietCompat[diet] === "restricted") {
          result.userProfileConflicts.push({
            type: "diet",
            diet,
            detail: `Not compatible with ${diet} diet`,
          });
          result.riskLevel = Math.max(result.riskLevel, 6);
          if (result.verdict !== VERDICT.AVOID) {
            result.verdict = VERDICT.WARNING;
          }
          result.reasons.push(`Incompatible with ${diet} diet`);
        }
      }
    }
  }

  // 2. Match against knowledge_additives (if ingredient is an additive)
  if (ingredient.isAdditive) {
    const addMatch = fuzzyMatchKnowledge(name, kb.additives, "name");
    if (addMatch) {
      result.knowledgeMatches.push({
        source: "knowledge_additives",
        id: addMatch.id,
        name: addMatch.name,
        eNumber: addMatch.e_number,
        category: addMatch.category,
        safetyInfo: addMatch.safety_info_en,
        regulatoryStatus: addMatch.regulatory_status_json,
      });

      // Check if restricted in user's country
      if (addMatch.restricted_in_json && userProfile?.country) {
        const restrictions = addMatch.restricted_in_json;
        if (
          Array.isArray(restrictions) &&
          restrictions.includes(userProfile.country)
        ) {
          result.userProfileConflicts.push({
            type: "country_restriction",
            country: userProfile.country,
            detail: "Restricted additive in your country",
          });
          result.riskLevel = Math.max(result.riskLevel, 7);
          result.warnings.push(
            `Restricted additive in ${userProfile.country}`
          );
        }
      }

      // Elevate risk for additives with safety concerns
      if (
        addMatch.safety_info_en &&
        (addMatch.safety_info_en.toLowerCase().includes("avoid") ||
          addMatch.safety_info_en.toLowerCase().includes("limited"))
      ) {
        result.riskLevel = Math.max(result.riskLevel, 4);
        result.reasons.push(`Additive with safety concerns: ${addMatch.name}`);
      }
    }
  }

  // 3. Match against knowledge_allergens
  const allergenMatch = kb.allergens.find((a) => {
    const aName = (a.allergen_name || "").toLowerCase();
    return name.includes(aName) || aName.includes(name);
  });
  if (allergenMatch && userProfile?.foodAllergies?.length) {
    for (const allergy of userProfile.foodAllergies) {
      const aName = (allergenMatch.allergen_name || "").toLowerCase();
      if (aName.includes(allergy.toLowerCase()) || allergy.toLowerCase().includes(aName)) {
        result.userProfileConflicts.push({
          type: "allergy_match",
          allergen: allergenMatch.allergen_name,
          severity: allergenMatch.severity_level,
        });
        result.riskLevel = Math.max(result.riskLevel, 9);
        result.verdict = VERDICT.AVOID;
        result.warnings.push(
          `ALLERGEN: ${allergenMatch.allergen_name} (${allergenMatch.severity_level})`
        );
      }
    }
  }

  // 4. Determine final verdict based on risk level
  // ── User-profile-enforced checks ──────────────────────────────
  // Diabetes: any sugar/sweetener ingredient → automatic WARNING or AVOID
  const hasDiabetes = (userProfile?.medicalConditions || []).some(
    (c) => c.toLowerCase().includes("diabetes") || c === "diabetes"
  );
  if (hasDiabetes) {
    const isSweetener =
      (ingredient.category || "").toLowerCase().includes("sweetener") ||
      name.includes("sugar") || name.includes("syrup") ||
      name.includes("fructose") || name.includes("glucose") ||
      name.includes("sucrose") || name.includes("dextrose") ||
      name.includes("maltodextrin") || name.includes("honey") ||
      name.includes("molasses") || name.includes("agave") ||
      name.includes("cane") || name.includes("corn syrup");
    if (isSweetener && result.verdict !== VERDICT.AVOID) {
      result.riskLevel = Math.max(result.riskLevel, 7);
      result.verdict = VERDICT.WARNING;
      result.userProfileConflicts.push({
        type: "diabetes_sugar_restriction",
        condition: "diabetes",
        detail: "High sugar/sweetener ingredient conflicts with diabetes management",
      });
      result.warnings.push(
        `DIABETES: ${ingredient.translatedEn || name} is a sugar/sweetener — may spike blood glucose`
      );
    }
  }

  if (result.verdict === VERDICT.AVOID) {
    // Already set by allergy match
  } else if (result.riskLevel >= 7) {
    result.verdict = VERDICT.AVOID;
  } else if (result.riskLevel >= 5) {
    result.verdict = VERDICT.WARNING;
  } else if (result.riskLevel >= 2) {
    result.verdict = VERDICT.CAUTION;
  } else if (result.knowledgeMatches.length > 0) {
    result.verdict = VERDICT.SAFE;
  }

  return result;
}

/**
 * Fuzzy match an ingredient name against a knowledge base array.
 * Looks for exact match first, then partial/contains match.
 */
function fuzzyMatchKnowledge(name, kbArray, nameField) {
  if (!name || !kbArray?.length) return null;

  const lowerName = name.trim();

  // Exact match
  const exact = kbArray.find(
    (k) => (k[nameField] || "").toLowerCase() === lowerName
  );
  if (exact) return exact;

  // Contains match (ingredient name contains KB entry name or vice versa)
  const partial = kbArray.find((k) => {
    const kName = (k[nameField] || "").toLowerCase();
    return (
      kName.length > 3 &&
      (lowerName.includes(kName) || kName.includes(lowerName))
    );
  });
  if (partial) return partial;

  return null;
}

module.exports = { process };
