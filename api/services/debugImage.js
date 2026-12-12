/**
 * Debug helper — log and persist the JPEG the API actually received.
 * Files land in api/debug-scans/ (gitignored). Keeps last-ocr.jpg plus
 * the 10 most recent timestamped copies.
 */

const fs = require("fs");
const path = require("path");

const DEBUG_DIR = path.join(__dirname, "..", "debug-scans");
const MAX_TIMESTAMPED = 10;

function saveReceivedJpeg(imageBase64, source = "analyze") {
  if (String(process.env.DEBUG_SAVE_SCANS || "true").toLowerCase() === "false") {
    return;
  }

  try {
    if (!imageBase64 || typeof imageBase64 !== "string") {
      console.warn(`[debug-image] ${source}: no imageBase64 on request`);
      return;
    }

    const buf = Buffer.from(imageBase64, "base64");
    const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const sizeKb = Math.round(buf.length / 1024);

    console.log(
      `[debug-image] ${source}: ${imageBase64.length} base64 chars → ${buf.length} bytes (${sizeKb} KB), jpeg=${isJpeg}`
    );

    if (buf.length < 100) {
      console.warn("[debug-image] payload too small to be a real photo — not writing file");
      return;
    }

    fs.mkdirSync(DEBUG_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const timestamped = path.join(DEBUG_DIR, `ocr-${stamp}.jpg`);
    const latest = path.join(DEBUG_DIR, "last-ocr.jpg");
    fs.writeFileSync(timestamped, buf);
    fs.writeFileSync(latest, buf);
    pruneOld(DEBUG_DIR);
    console.log(`[debug-image] wrote ${timestamped}`);
    console.log(`[debug-image] wrote ${latest}`);
  } catch (err) {
    console.warn("[debug-image] save failed:", err.message);
  }
}

function pruneOld(dir) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("ocr-") && f.endsWith(".jpg"))
    .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => a.t - b.t);

  while (files.length > MAX_TIMESTAMPED) {
    const oldest = files.shift();
    try {
      fs.unlinkSync(path.join(dir, oldest.f));
    } catch (_) {
      /* ignore */
    }
  }
}

module.exports = { saveReceivedJpeg };
