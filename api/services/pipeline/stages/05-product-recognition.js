/**
 * Stage 5 — Product Recognition
 *
 * Identifies and categorizes the scanned product. When a barcode is
 * available, queries the Open Food Facts API for global product data.
 * Falls back gracefully to database/AI-extracted fields.
 */

/**
 * Build an AbortSignal that fires after `ms` — a portable replacement for
 * `AbortSignal.timeout()`, which is unavailable in some JS runtimes (React Native).
 */
function buildTimeoutSignal(ms) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ms);
  if (typeof timeoutId !== 'undefined' && timeoutId && timeoutId.unref) timeoutId.unref();
  return controller.signal;
}

async function process(ctx) {
  const { scan } = ctx;
  const barcode = scan.barcode || null;

  // ── Try Open Food Facts if a barcode was detected ──────────────────
  let offData = null;

  // Fast-path: if a prior OFF lookup already resolved this product and placed
  // the data on ctx.scan, reuse it verbatim instead of re-querying the API.
  if (scan.offIngredients != null || scan.offNutriments != null) {
    offData = {
      product_name: scan.productName || null,
      product_name_en: scan.productNameEn || null,
      brands: scan.brand || null,
      categories_tags: scan.category ? [`en:${scan.category.replace(/\s+/g, "-")}`] : [],
      nutriments: scan.offNutriments || {},
      ingredients_text: scan.offIngredients || null,
      nova_group: scan.novaGroup ?? null,
      nutriscore_grade: scan.nutriScore ?? null,
    };
    console.log(`[stage:5] ✅ Reusing OFF fast-path data for barcode ${barcode || scan.barcode || "?"}`);
  } else if (barcode) {
    try {
      console.log(`[stage:5] 🔍 Querying Open Food Facts for barcode ${barcode}…`);
      const offRes = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${barcode}.json`,
        { signal: buildTimeoutSignal(5000) }
      );
      if (offRes.ok) {
        const offJson = await offRes.json();
        if (offJson.status === 1 && offJson.product) {
          offData = offJson.product;
          console.log(
            `[stage:5] ✅ Open Food Facts match: "${offData.product_name || barcode}" ` +
            `(brands: ${offData.brands || "?"}, nova: ${offData.nova_group || "?"})`
          );
        } else {
          console.log(`[stage:5] ⚠️ Open Food Facts: product not found for barcode ${barcode}`);
        }
      }
    } catch (err) {
      console.warn(`[stage:5] Open Food Facts query failed:`, err.message);
    }
  }

  // ── Build enriched product object ─────────────────────────────────
  ctx.product = {
    // Core identity — prefer OFF data, fall back to scan/AI fields
    name: offData?.product_name || scan.productName || "Unknown Product",
    nameEn: offData?.product_name_en || scan.productNameEn || offData?.product_name || scan.productName || null,
    nameZh: scan.productNameZh || null,
    brand: offData?.brands || scan.brand || null,
    manufacturer: offData?.manufacturing_places || scan.manufacturer || null,

    // Classification
    category: offData?.categories_tags?.[0]
      ? offData.categories_tags[0].replace(/^en:/, "").replace(/-/g, " ")
      : scan.category || "unclassified",
    barcode: barcode,

    // Certifications
    certifications: offData?.labels_tags
      ? offData.labels_tags.map((l) => l.replace(/^en:/, ""))
      : (scan.certifications || []),

    // Nutrition enrichment from OFF
    offNutrition: offData?.nutriments
      ? {
          energy_kcal: offData.nutriments["energy-kcal_100g"] ?? offData.nutriments["energy-kcal"] ?? null,
          protein_g: offData.nutriments.proteins_100g ?? offData.nutriments.proteins ?? null,
          total_fat_g: offData.nutriments.fat_100g ?? offData.nutriments.fat ?? null,
          saturated_fat_g: offData.nutriments["saturated-fat_100g"] ?? offData.nutriments["saturated-fat"] ?? null,
          total_carbohydrates_g: offData.nutriments.carbohydrates_100g ?? offData.nutriments.carbohydrates ?? null,
          sugars_g: offData.nutriments.sugars_100g ?? offData.nutriments.sugars ?? null,
          fiber_g: offData.nutriments.fiber_100g ?? offData.nutriments.fiber ?? null,
          sodium_mg: offData.nutriments.salt_100g
            ? Math.round(offData.nutriments.salt_100g / 2.5 * 1000)
            : null,
        }
      : null,

    // OFF ingredient enrichment
    offIngredients: offData?.ingredients_text || null,
    offIngredientsList: offData?.ingredients?.map((i) => ({
      id: i.id || null,
      text: i.text || i.ingredients_text || null,
      isAdditive: i.id?.startsWith("en:e") || false,
    })) || [],

    // NOVA processing score (1=unprocessed, 4=ultra-processed)
    novaGroup: offData?.nova_group ?? null,
    nutriScore: offData?.nutriscore_grade ?? null,
    ecoScore: offData?.ecoscore_grade ?? null,

    // Recognition quality
    recognition: {
      level: offData ? "full" : (scan.barcode ? "barcode-only" : determineRecognitionLevel(scan)),
      source: offData ? "open-food-facts" : (scan.barcode ? "barcode" : (scan.brand ? "brand-match" : "name-only")),
      confidence: offData ? 0.95 : (scan.barcode ? 0.9 : scan.brand ? 0.7 : 0.4),
    },

    aiRecognition: null,
  };

  console.log(
    `[stage:5] Product recognized: "${ctx.product.name}" ` +
    `(level: ${ctx.product.recognition.level}, source: ${ctx.product.recognition.source}, confidence: ${ctx.product.recognition.confidence})`
  );

  return ctx;
}

function determineRecognitionLevel(scan) {
  if (scan.barcode && scan.brand && scan.category) return "full";
  if (scan.brand || scan.category) return "partial";
  return "minimal";
}

module.exports = { process };
