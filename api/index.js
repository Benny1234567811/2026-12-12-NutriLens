require("dotenv").config();
const express = require("express");
const { Readable } = require("stream");
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Global 45-second server timeout
app.use((req, res, next) => {
  res.setTimeout(45000, () => {
    if (!res.headersSent) {
      res.status(504).json({ success: false, detail: "The analysis took too long to complete. Please try again." });
    }
  });
  next();
});

const { getAiModel, getChatCompletionsUrl, getAiHeaders, getAiBaseUrl, getAiKey } = require("./services/openrouter");

// ── Global Service Helper ──────────────────────────────────────────────
// AI/model calls get a strict 12s timeout so a single slow upstream request
// fails gracefully instead of hanging the request handler.
async function callService(path, body) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  const isChatCompletions = path.startsWith("/openrouter/");
  const url = isChatCompletions
    ? getChatCompletionsUrl()
    : `${getAiBaseUrl()}${path}`;
  try {
    return await fetch(url, {
      method: "POST",
      headers: isChatCompletions
        ? getAiHeaders()
        : {
            Authorization: `Bearer ${getAiKey()}`,
            "Content-Type": "application/json",
          },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Shared modules ─────────────────────────────────────────────────────
const pipeline = require("./services/pipeline/pipeline");
const db = require("./services/db");
const { saveReceivedJpeg } = require("./services/debugImage");

// ── NDIE Pipeline ──────────────────────────────────────────────────────

/**
 * POST /ndie/analyze
 *
 * Runs the NutriLens Decision Intelligence Engine.
 *
 * Mode A — Vision AI (new scan from photo):
 *   Body: { imageBase64: "...", userId?: string, persist?: boolean }
 *
 * Mode B — Database (re-analyze existing scan):
 *   Body: { scanId: "scan-1", userId?: string, persist?: boolean }
 *
 * Returns the recommendation object with timing + the scanId for navigation.
 */
app.post("/ndie/analyze", async (req, res) => {
  const serverStartMs = Date.now();
  try {
    const { scanId, imageBase64, userId, profile, preferredLanguages, persist = true } = req.body;

    if (!scanId && !imageBase64) {
      return res.status(400).json({
        success: false,
        detail: "Missing required field: provide scanId or imageBase64.",
      });
    }

    if (imageBase64) saveReceivedJpeg(imageBase64, "POST /ndie/analyze");

    // Run the pipeline with a 45-second server-side timeout
    const result = await Promise.race([
      pipeline.run({
        scanId,
        imageBase64,
        userId,
        inlineProfile: profile,
        preferredLanguages: preferredLanguages || profile?.preferredLanguages,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Pipeline timed out")), 45000)
      ),
    ]);

    // Persist results to database
    const effectiveScanId = result.context?.scanId || scanId;
    if (persist && result.recommendation && effectiveScanId) {
      try {
        await pipeline.persistResults(effectiveScanId, result);
      } catch (persistErr) {
        console.error("[ndie] Persist error:", persistErr.message);
      }
    }

    result.serverTotalMs = Date.now() - serverStartMs;

    res.json({
      success: true,
      data: result,
      scanId: effectiveScanId,
    });
  } catch (err) {
    const elapsed = Date.now() - serverStartMs;
    console.error(`[ndie] Pipeline error after ${elapsed}ms:`, err.message);

    if (err.message === "Pipeline timed out") {
      return res.status(504).json({
        success: false,
        detail: "The analysis took too long to complete. Please try scanning again in better lighting.",
      });
    }

    res.status(500).json({
      success: false,
      detail: "This product could not be analyzed. We were unable to extract enough information from the label.",
    });
  }
});

/**
 * POST /ndie/analyze/stream
 *
 * Streaming variant of /ndie/analyze. Runs the full pipeline and emits
 * Server-Sent Events (SSE) with live, stage-by-stage progress so the client
 * can show real-time feedback instead of a static spinner.
 *
 * Event shapes (each line is `data: <JSON>\n\n`):
 *   { type: "stage", stage, label, status }  — progress update
 *   { type: "result", success, data, scanId } — final result
 *   { type: "error", detail }                — fatal error
 */
app.post("/ndie/analyze/stream", async (req, res) => {
  const { scanId, imageBase64, userId, profile, preferredLanguages, persist = true } = req.body;

  if (!scanId && !imageBase64) {
    return res.status(400).json({
      success: false,
      detail: "Missing required field: provide scanId or imageBase64.",
    });
  }

  if (imageBase64) saveReceivedJpeg(imageBase64, "POST /ndie/analyze/stream");

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (event) => {
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch (_) {
      /* client may have disconnected mid-stream */
    }
  };

  const serverStartMs = Date.now();

  try {
    // ── SINGLE PIPELINE RUN ─────────────────────────────────────────
    // The main pipeline (stage 2, OCR/Vision extraction) already extracts a
    // barcode field AND reads the full label in a single GPT-4o-mini call. The
    // Open Food Facts lookup for that barcode happens later inside the
    // product-recognition stage — so we no longer spend a second, standalone
    // vision call here just to detect a barcode up front.
    const result = await pipeline.run({
      scanId,
      imageBase64,
      userId,
      inlineProfile: profile,
      preferredLanguages: preferredLanguages || profile?.preferredLanguages,
      onStage: ({ name, label, status }) => {
        send({ type: "stage", stage: name, label, status, ms: Date.now() - serverStartMs });
      },
    });

    // Persist results to database
    const effectiveScanId = result.context?.scanId || scanId;
    if (persist && result.recommendation && effectiveScanId) {
      try {
        await pipeline.persistResults(effectiveScanId, result);
      } catch (persistErr) {
        console.error("[ndie] Persist error:", persistErr.message);
      }
    }

    result.serverTotalMs = Date.now() - serverStartMs;
    send({ type: "result", success: true, data: result, scanId: effectiveScanId });
  } catch (err) {
    console.error(`[ndie::stream] Pipeline error after ${Date.now() - serverStartMs}ms:`, err.message);
    send({ type: "error", detail: err.message || "Analysis failed. Please try again." });
  } finally {
    res.end();
  }
});

/** GET /ndie/health */
app.get("/ndie/health", (req, res) => {
  res.json({ status: "ok", pipeline: "NDIE v1.0.0", stages: pipeline.stages.map((s) => s.name), stageCount: pipeline.stages.length });
});

// ── Barcode Detection (fast-path before full vision) ─────────────────────
// A narrow, cheap prompt that ONLY looks for a barcode. If found, the caller
// can query Open Food Facts directly and skip the expensive full Vision OCR.
app.post("/ndie/detect-barcode", async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ barcode: null, success: false });
    }

    const response = await callService("/openrouter/v1/chat/completions", {
      model: getAiModel(),
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Look at this food package image. If there is a barcode, return ONLY its digits (no spaces, no dashes, no other text). If there is NO barcode, return the single word NONE. Nothing else." },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}`, detail: "low" } },
        ],
      }],
      max_tokens: 60,
      temperature: 0.0,
    });

    const data = await response.json();
    const raw = (data.choices?.[0]?.message?.content || "").trim();
    const barcode = raw && raw.toUpperCase() !== "NONE" && /^[0-9]{6,14}$/.test(raw.replace(/[\s\-]/g, ""))
      ? raw.replace(/[\s\-]/g, "")
      : null;

    res.json({ barcode, success: !!barcode });
  } catch (err) {
    console.error("[detect-barcode] Error:", err.message);
    res.json({ barcode: null, success: false });
  }
});

// ── Barcode-based Open Food Facts fast-path lookup ──────────────────────
// Given a barcode, query OFF directly (no vision involved) and return the
// product name, Nutri-Score, ingredients, and nutrition facts if found.
app.get("/ndie/off-lookup/:barcode", async (req, res) => {
  const { barcode } = req.params;
  if (!/^[0-9]{6,14}$/.test(barcode)) {
    return res.status(400).json({ success: false, detail: "Invalid barcode" });
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const offRes = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`, { signal: controller.signal, headers: { "User-Agent": "NutriLens/1.0 (beta)" } });
    clearTimeout(timeoutId);

    if (!offRes.ok) {
      return res.status(offRes.status).json({ success: false, detail: "Open Food Facts unavailable" });
    }

    const offJson = await offRes.json();
    if (offJson.status !== 1 || !offJson.product) {
      return res.json({ success: false, found: false });
    }

    const p = offJson.product;
    res.json({
      success: true,
      found: true,
      product: {
        name: p.product_name || p.generic_name || null,
        brand: p.brands || null,
        category: p.categories_tags?.[0]?.replace(/^en:/, "").replace(/-/g, " ") || null,
        nutriScore: p.nutriscore_grade || null,
        novaGroup: p.nova_group || null,
        ingredientsText: p.ingredients_text || null,
        nutrition: {
          energy_kcal: p.nutriments?.["energy-kcal_100g"] ?? p.nutriments?.["energy-kcal"] ?? null,
          protein_g: p.nutriments?.proteins_100g ?? p.nutriments?.proteins ?? null,
          total_fat_g: p.nutriments?.fat_100g ?? p.nutriments?.fat ?? null,
          saturated_fat_g: p.nutriments?.["saturated-fat_100g"] ?? p.nutriments?.["saturated-fat"] ?? null,
          total_carbohydrates_g: p.nutriments?.carbohydrates_100g ?? p.nutriments?.carbohydrates ?? null,
          sugars_g: p.nutriments?.sugars_100g ?? p.nutriments?.sugars ?? null,
          fiber_g: p.nutriments?.fiber_100g ?? p.nutriments?.fiber ?? null,
          sodium_mg: p.nutriments?.salt_100g ? Math.round(p.nutriments.salt_100g / 2.5 * 1000) : null,
        },
      },
    });
  } catch (err) {
    console.error("[off-lookup] Error:", err.message);
    res.status(502).json({ success: false, detail: "Open Food Facts lookup failed" });
  }
});

// ── Quick Text Detection (for real-time scanning) ──────────────────────
app.post("/ndie/detect-text", async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ text: "", success: false });
    }

    // Fast vision call — just text extraction, no analysis
    const response = await callService("/openrouter/v1/chat/completions", {
      model: getAiModel(),
      messages: [{
        role: "user",
        content: [
          { type: "text", text: "Extract ONLY the visible text from this food package image. Return ONLY the raw text, no JSON, no explanation. If no text is visible, return 'NO_TEXT'." },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}`, detail: "low" } },
        ],
      }],
      max_tokens: 200,
      temperature: 0.0,
    });

    const data = await response.json();
    const rawText = data.choices?.[0]?.message?.content || "";
    const text = rawText === "NO_TEXT" ? "" : rawText.trim();

    res.json({ text, success: true, length: text.length });
  } catch (err) {
    console.error("[detect-text] Error:", err.message);
    res.json({ text: "", success: false });
  }
});

// ── AI Chat (non-streaming) ────────────────────────────────────────────
app.post("/chat", async (req, res) => {
  try {
    const { messages, model } = req.body;
    const response = await callService("/openrouter/v1/chat/completions", { model: model || getAiModel(), messages });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    console.error("Chat error:", err);
    res.status(500).json({ error: "Chat request failed" });
  }
});

// ── AI Chat (streaming) ────────────────────────────────────────────────
app.post("/chat/stream", async (req, res) => {
  try {
    const { messages, model } = req.body;
    const response = await callService("/openrouter/v1/chat/completions", { model: model || getAiModel(), messages, stream: true });
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    Readable.fromWeb(response.body).pipe(res);
  } catch (err) {
    console.error("Stream error:", err);
    res.status(500).json({ error: "Stream request failed" });
  }
});

// ── Send Email ─────────────────────────────────────────────────────────
app.post("/send-email", async (req, res) => {
  try {
    const { to, subject, html } = req.body;
    const response = await callService("/resend/emails", { from: "noreply@nutrilens.app", to, subject, html });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (err) {
    console.error("Email error:", err);
    res.status(500).json({ error: "Email request failed" });
  }
});

// ── Feedback ───────────────────────────────────────────────────────────
app.post("/feedback", async (req, res) => {
  try {
    const { type, message, rating, scanId, userId } = req.body;
    if (!type || !message) return res.status(400).json({ success: false, error: "Please provide both a feedback type and message." });

    const validTypes = ["bug", "feature", "recommendation_helpful", "general"];
    if (!validTypes.includes(type)) return res.status(400).json({ success: false, error: "Invalid feedback type." });

    await db.insert("feedback", {
      user_id: userId || null,
      type,
      message: message.trim().slice(0, 2000),
      rating: rating || null,
      scan_id: scanId || null,
      metadata_json: { submittedAt: new Date().toISOString() },
    });

    res.json({ success: true, message: "Thank you for your feedback!" });
  } catch (err) {
    console.error("[feedback] Error:", err.message);
    res.status(500).json({ success: false, error: "Unable to save your feedback right now. Please try again." });
  }
});

// ── Health Check ───────────────────────────────────────────────────────
app.get("/health", (req, res) => res.json({ status: "ok" }));

app.get("/", (req, res) => {
  res.json({ project: process.env.RAPIDNATIVE_PROJECT_ID, environment: process.env.RAPIDNATIVE_ENV, message: "NutriLens API running", version: "1.0.0" });
});

app.listen(port, () =>
  console.log("[api] NutriLens API running on port " + port + " model=" + getAiModel())
);
