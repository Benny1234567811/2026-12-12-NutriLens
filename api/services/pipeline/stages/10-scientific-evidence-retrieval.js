/**
 * Stage 10 — Scientific Evidence Retrieval
 *
 * Retrieves relevant scientific references for the analyzed ingredients
 * and nutrition findings. Cross-references knowledge_scientific_refs and
 * knowledge_evidence_links to build an evidence trail.
 */

const db = require("../../db");

async function process(ctx) {
  const { ingredientAnalysis } = ctx;

  if (!ingredientAnalysis?.results?.length) {
    ctx.scientificEvidence = {
      references: [],
      count: 0,
      evidenceLevels: {},
      summary: "No ingredients to retrieve evidence for.",
    };
    console.log("[stage:10] No ingredients — skipping evidence retrieval");
    return ctx;
  }

  // Collect all knowledge match IDs from ingredient analysis
  const matchedKnowledgeIds = new Set();
  const matchedEvidenceIds = new Set();

  for (const result of ingredientAnalysis.results) {
    for (const match of result.knowledgeMatches || []) {
      if (match.id) matchedKnowledgeIds.add(match.id);
    }
  }

  if (matchedKnowledgeIds.size === 0) {
    ctx.scientificEvidence = {
      references: [],
      count: 0,
      evidenceLevels: {},
      summary: "No knowledge matches found — no evidence to retrieve.",
    };
    console.log("[stage:10] No knowledge matches — no evidence");
    return ctx;
  }

  // Fetch evidence links that reference our matched knowledge entities
  let evidenceLinks = [];
  try {
    const allLinks = await db.findAll("knowledge_evidence_links");
    evidenceLinks = (allLinks || []).filter((link) =>
      matchedKnowledgeIds.has(link.target_id)
    );
    for (const link of evidenceLinks) {
      if (link.evidence_id) matchedEvidenceIds.add(link.evidence_id);
    }
  } catch (err) {
    console.warn("[stage:10] Evidence links fetch failed:", err.message);
  }

  // Also fetch evidence directly referenced by knowledge_ingredients
  for (const result of ingredientAnalysis.results) {
    for (const match of result.knowledgeMatches || []) {
      if (match.source === "knowledge_ingredients") {
        // Try to get the full record to access scientific_refs_json
        try {
          const ingRecord = await db.findById("knowledge_ingredients", match.id);
          const refs = ingRecord?.scientific_refs_json;
          if (Array.isArray(refs)) {
            for (const refId of refs) {
              matchedEvidenceIds.add(refId);
            }
          }
        } catch {
          // Skip if not found
        }
      }
    }
  }

  // Fetch the actual scientific reference records
  let evidenceRecords = [];
  if (matchedEvidenceIds.size > 0) {
    try {
      const allRefs = await db.findAll("knowledge_scientific_refs");
      evidenceRecords = (allRefs || []).filter((ref) =>
        matchedEvidenceIds.has(ref.id)
      );
    } catch (err) {
      console.warn("[stage:10] Evidence records fetch failed:", err.message);
    }
  }

  // Build structured evidence output
  const references = evidenceRecords.map((ref) => ({
    id: ref.id,
    organization: ref.organization || "Unknown",
    title: ref.reference_title || "Untitled",
    publicationDate: ref.publication_date || null,
    lastReviewed: ref.last_reviewed || null,
    evidenceLevel: ref.evidence_level || "unknown",
    confidenceLevel: ref.confidence_level || "medium",
    sourceType: ref.source_type || "unknown",
    country: ref.country || ref.country_or_region || null,
    regulatoryStatus: ref.regulatory_status || null,
    summary: ref.summary_en || null,
    url: ref.reference_url || null,
    topicTags: ref.topic_tags_json || [],
  }));

  // Count by evidence level
  const evidenceLevels = {};
  for (const ref of references) {
    const level = ref.evidenceLevel || "unknown";
    evidenceLevels[level] = (evidenceLevels[level] || 0) + 1;
  }

  // Build summary
  const strongCount = evidenceLevels.strong || 0;
  const moderateCount = evidenceLevels.moderate || 0;
  const limitedCount = evidenceLevels.limited || 0;

  ctx.scientificEvidence = {
    references,
    count: references.length,
    evidenceLevels,
    summary:
      references.length > 0
        ? `${references.length} scientific references found ` +
          `(${strongCount} strong, ${moderateCount} moderate, ${limitedCount} limited evidence)`
        : "No scientific evidence found for the matched ingredients.",
    linkedIngredients: matchedKnowledgeIds.size,
    linkedViaEvidenceLinks: evidenceLinks.length,
  };

  console.log(
    `[stage:10] Evidence retrieved: ${references.length} refs ` +
    `linked to ${matchedKnowledgeIds.size} knowledge entities`
  );

  return ctx;
}

module.exports = { process };
