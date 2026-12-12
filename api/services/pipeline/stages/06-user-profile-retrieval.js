/**
 * Stage 6 — User Profile Retrieval
 *
 * Fetches the user's food profile from the database. The profile contains
 * health goals, medical conditions, allergies, dietary preferences, and
 * language settings — all critical inputs for the recommendation engine.
 */

const db = require("../../db");

function parseLanguages(value) {
  if (Array.isArray(value) && value.length > 0) {
    return value.filter((item) => typeof item === "string");
  }
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((item) => typeof item === "string");
      }
    } catch {
      return [value];
    }
  }
  return null;
}

function applyRequestedLanguages(ctx) {
  const requested =
    parseLanguages(ctx.preferredLanguages) ||
    parseLanguages(ctx.inlineProfile?.preferredLanguages) ||
    parseLanguages(ctx.userProfile?.preferredLanguages);
  ctx.userProfile.preferredLanguages = requested && requested.length > 0 ? requested : ["en"];
}

async function process(ctx) {
  const { userId, inlineProfile } = ctx;

  // ── Inline profile from client — use directly, skip DB ──────────
  if (inlineProfile && !inlineProfile.isDefault) {
    ctx.userProfile = {
      id: null,
      userId: userId || null,
      healthGoals: inlineProfile.healthGoals || [],
      medicalConditions: inlineProfile.medicalConditions || [],
      foodAllergies: inlineProfile.foodAllergies || [],
      lifestyleDiets: inlineProfile.lifestyleDiets || [],
      religiousPreferences: inlineProfile.religiousPreferences || [],
      ingredientPreferences: inlineProfile.ingredientPreferences || {},
      preferredLanguages: parseLanguages(inlineProfile.preferredLanguages) || ["en"],
      strictness: inlineProfile.strictness || "moderate",
      country: inlineProfile.country || null,
    };
    applyRequestedLanguages(ctx);
    console.log(
      `[stage:6] Inline profile loaded: ` +
      `${ctx.userProfile.healthGoals.length} goals, ` +
      `${ctx.userProfile.medicalConditions.length} conditions, ` +
      `${ctx.userProfile.foodAllergies.length} allergies, ` +
      `${ctx.userProfile.lifestyleDiets.length} diets`
    );
    return ctx;
  }

  if (!userId) {
    // No user profile available — use sensible defaults
    ctx.userProfile = buildDefaultProfile();
    applyRequestedLanguages(ctx);
    console.log("[stage:6] No userId provided — using default profile");
    return ctx;
  }

  // Fetch the user's food profile
  let profile;
  try {
    const profiles = await db.findWhere(
      "food_profiles",
      `user_id = "${userId}"`
    );
    profile = profiles?.[0] ?? null;
  } catch (err) {
    console.warn(`[stage:6] Failed to fetch profile for ${userId}:`, err.message);
    profile = null;
  }

  if (!profile) {
    ctx.userProfile = buildDefaultProfile();
    applyRequestedLanguages(ctx);
    console.log(`[stage:6] No profile found for ${userId} — using defaults`);
    return ctx;
  }

  ctx.userProfile = {
    id: profile.id,
    userId: profile.user_id,

    // Health & medical
    healthGoals: profile.health_goals_json ?? [],
    medicalConditions: profile.medical_conditions_json ?? [],

    // Allergies & restrictions
    foodAllergies: profile.food_allergies_json ?? [],
    lifestyleDiets: profile.lifestyle_diets_json ?? [],
    religiousPreferences: profile.religious_preferences_json ?? [],

    // Ingredient-level preferences (avoid/safe list)
    ingredientPreferences: profile.ingredient_preferences_json ?? {},

    // Language preferences
    preferredLanguages: parseLanguages(profile.preferred_languages_json) || ["en"],

    // How strictly to apply the rules
    strictness: profile.strictness ?? "moderate",

    // Country (for regional regulations)
    country: profile.country ?? null,
  };

  applyRequestedLanguages(ctx);

  console.log(
    `[stage:6] Profile loaded for ${userId}: ` +
    `${ctx.userProfile.healthGoals.length} goals, ` +
    `${ctx.userProfile.foodAllergies.length} allergies, ` +
    `${ctx.userProfile.lifestyleDiets.length} diets, ` +
    `languages: ${ctx.userProfile.preferredLanguages.join(", ")}, ` +
    `strictness: ${ctx.userProfile.strictness}`
  );

  return ctx;
}

/**
 * Build a sensible default profile when no user is logged in
 * or no profile exists. Represents a "general population" baseline.
 */
function buildDefaultProfile() {
  return {
    id: null,
    userId: null,
    healthGoals: [],
    medicalConditions: [],
    foodAllergies: [],
    lifestyleDiets: [],
    religiousPreferences: [],
    ingredientPreferences: {},
    preferredLanguages: ["en"],
    strictness: "moderate",
    country: null,
    isDefault: true,
  };
}

module.exports = { process };
