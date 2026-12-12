import type { ScanLatency } from './scanLatency';

/**
 * Pipeline cache — prevents double pipeline execution and keeps the captured
 * frame so the report can show exactly what was sent to the API.
 *
 * Result entries expire after 60 seconds and are one-shot (consumed on read).
 * Images and latency stay longer so a report refresh still has debug data.
 */

const RESULT_TTL_MS = 60_000;
const IMAGE_TTL_MS = 30 * 60_000;

const results = new Map<string, { data: any; ts: number }>();
const images = new Map<string, { base64: string; ts: number }>();
const latencies = new Map<string, { data: ScanLatency; ts: number }>();

export function set(
  scanId: string,
  data: any,
  imageBase64?: string | null,
  latency?: ScanLatency | null
): void {
  results.set(scanId, { data, ts: Date.now() });
  if (imageBase64) {
    images.set(scanId, { base64: imageBase64, ts: Date.now() });
  }
  if (latency) {
    latencies.set(scanId, { data: latency, ts: Date.now() });
  }
}

export function get(scanId: string): any | null {
  const entry = results.get(scanId);
  if (!entry) return null;
  if (Date.now() - entry.ts > RESULT_TTL_MS) {
    results.delete(scanId);
    return null;
  }
  results.delete(scanId);
  return entry.data;
}

export function getImage(scanId: string): string | null {
  const entry = images.get(scanId);
  if (!entry) return null;
  if (Date.now() - entry.ts > IMAGE_TTL_MS) {
    images.delete(scanId);
    return null;
  }
  return entry.base64;
}

export function getLatency(scanId: string): ScanLatency | null {
  const entry = latencies.get(scanId);
  if (!entry) return null;
  if (Date.now() - entry.ts > IMAGE_TTL_MS) {
    latencies.delete(scanId);
    return null;
  }
  return entry.data;
}
