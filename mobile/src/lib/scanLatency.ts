/**
 * Client-side scan latency — used to find where the camera scanner spends time.
 * Times are milliseconds unless noted.
 */

export type ClientStageMark = {
  name: string;
  label: string;
  status: string;
  atMs: number;
};

export type ScanLatency = {
  detectWaitMs: number;
  healthCheckMs: number;
  captureMs: number;
  payloadKb: number;
  timeToFirstStageMs: number | null;
  pipelineMs: number;
  analysisMs: number;
  sessionMs: number;
  stages: ClientStageMark[];
  slowestServerStage: { name: string; ms: number } | null;
  serverTotalMs: number | null;
};

export function formatMs(ms: number | null | undefined): string {
  if (ms == null || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function toneForMs(ms: number): string {
  if (ms >= 8000) return 'rgba(220,38,38,1)';
  if (ms >= 3000) return 'rgba(234,179,8,1)';
  return 'rgba(22,163,89,1)';
}

export function slowestServerStage(
  timing: Record<string, number> | null | undefined
): { name: string; ms: number } | null {
  if (!timing) return null;
  const entries = Object.entries(timing).filter(([k]) => k !== 'total');
  if (entries.length === 0) return null;
  const [name, ms] = entries.sort((a, b) => b[1] - a[1])[0];
  return { name, ms };
}

/** Client phases that dominate end-to-end scanner wait, for tuning. */
export function bottleneckHint(latency: ScanLatency): string {
  const phases: { name: string; ms: number; hint: string }[] = [
    {
      name: 'detect wait',
      ms: latency.detectWaitMs,
      hint: 'Most time was spent before the capture button was used. Tap Capture Now when the label is in frame.',
    },
    {
      name: 'health check',
      ms: latency.healthCheckMs,
      hint: 'The /health ping is slow. Skip it after the first successful scan in a session, or check LAN/API reachability.',
    },
    {
      name: 'capture + compress',
      ms: latency.captureMs,
      hint: 'takePictureAsync / JPEG resize is the bottleneck. Keep skipProcessing, and consider a smaller long-edge than 1024px.',
    },
    {
      name: 'time to first stage',
      ms: latency.timeToFirstStageMs ?? 0,
      hint: 'Network or API cold start before the first SSE stage. Check Wi-Fi/API host and payload size.',
    },
    {
      name: 'pipeline',
      ms: latency.pipelineMs,
      hint: latency.slowestServerStage
        ? `Server work dominates after the first stage. Slowest stage: ${latency.slowestServerStage.name} (${Math.round(latency.slowestServerStage.ms)} ms).`
        : 'Server pipeline time dominates after the first SSE event.',
    },
  ];
  const top = [...phases].sort((a, b) => b.ms - a.ms)[0];
  if (!top || top.ms < 400) {
    return 'No single client phase dominated this scan.';
  }
  if (latency.payloadKb >= 400 && (top.name === 'time to first stage' || top.name === 'pipeline')) {
    return `${top.hint} Upload was ${latency.payloadKb} KB — smaller JPEGs usually cut this.`;
  }
  return top.hint;
}
