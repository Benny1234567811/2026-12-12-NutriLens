/**
 * Stage 1 — Scan Input
 *
 * Validates incoming scan data and normalizes it into the pipeline context.
 * Two modes:
 *   A) imageBase64 provided → defer to stage 2 (Vision AI will create scan)
 *   B) scanId provided → fetch existing scan from DB (legacy/review mode)
 */

async function process(ctx, db) {
  const { scanId, imageBase64, offScan } = ctx;

  // ── Mode C: Open Food Facts fast-path — scan was pre-populated by OFF ──
  // The caller already looked up the barcode in OFF and provided the product.
  // We populate ctx.scan directly so stage 2 (Vision OCR) can be skipped.
  if (offScan) {
    ctx.scan = {
      id: null,
      productName: offScan.productName || null,
      productNameEn: offScan.productNameEn || null,
      productNameZh: null,
      brand: offScan.brand || null,
      originLanguage: null,
      imageUrl: null,
      barcode: offScan.barcode || null,
      manufacturer: offScan.brand || null,
      category: offScan.category || null,
      certifications: null,
      nutritionJson: offScan.nutriments || null,
      createdAt: null,
      isDynamic: true,
      offIngredients: offScan.ingredients_text || null,
      offNutriments: offScan.nutriments || null,
      novaGroup: offScan.nova_group || null,
      nutriScore: offScan.nutriscore_grade || null,
    };
    // Mark so stage 2 (OCR) is skipped below.
    ctx.hasOffScan = true;
    console.log(`[stage:1] OFF fast-path mode — barcode ${offScan.barcode} resolved via Open Food Facts`);
    return ctx;
  }

  // ── Mode A: Vision AI — stage 2 will create the scan ──────────────
  if (imageBase64) {
    ctx.scan = {
      id: null,                // populated by stage 2 after Vision AI + DB insert
      productName: null,
      productNameEn: null,
      productNameZh: null,
      brand: null,
      originLanguage: null,
      imageUrl: null,
      barcode: null,
      manufacturer: null,
      category: null,
      certifications: null,
      nutritionJson: null,
      createdAt: null,
      isDynamic: true,        // flag for downstream stages
    };
    console.log(`[stage:1] Vision AI mode — deferring scan creation to stage 2`);
    return ctx;
  }

  // ── Mode B: Existing scan ID ──────────────────────────────────────
  if (!scanId) {
    throw new Error("[stage:1] Missing scanId or imageBase64 in pipeline context");
  }

  let scan;
  try {
    scan = await db.findById("scans", scanId);
  } catch (err) {
    throw new Error(`[stage:1] Scan not found: ${scanId} — ${err.message}`);
  }

  ctx.scan = {
    id: scan.id,
    productName: scan.product_name ?? null,
    productNameEn: scan.product_name_en ?? null,
    productNameZh: scan.product_name_zh ?? null,
    brand: scan.brand ?? null,
    originLanguage: scan.origin_language ?? null,
    imageUrl: scan.image_url ?? null,
    barcode: scan.barcode ?? null,
    manufacturer: scan.manufacturer ?? null,
    category: scan.product_category ?? null,
    certifications: scan.certifications_json ?? null,
    nutritionJson: scan.nutrition_json ?? null,
    createdAt: scan.createdAt ?? null,
    isDynamic: false,
  };

  console.log(`[stage:1] Scan input validated: ${scanId}`);
  return ctx;
}

module.exports = { process };
