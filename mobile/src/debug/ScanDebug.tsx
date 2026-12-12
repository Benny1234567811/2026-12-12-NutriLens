import { View, Text, Image } from 'react-native';
import { ClockIcon, ScanLineIcon } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { SCAN_DEBUG_ENABLED } from './flags';
import { formatMs, toneForMs, bottleneckHint, type ScanLatency } from '@/src/lib/scanLatency';

cssInterop(ClockIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ScanLineIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

export function debugElapsedSuffix(ms: number): string {
  return SCAN_DEBUG_ENABLED && ms > 0 ? ` · ${formatMs(ms)}` : '';
}

export function ScanDebugCameraHud({
  scanning,
  elapsedMs,
  progressLabel,
  detectedText,
  charCount,
}: {
  scanning: boolean;
  elapsedMs: number;
  progressLabel: string | null;
  detectedText: string | null;
  charCount: number;
}) {
  if (!SCAN_DEBUG_ENABLED) return null;

  return (
    <>
      {elapsedMs > 0 ? (
        <View style={{
          position: 'absolute', top: 12, alignSelf: 'center', left: 40, right: 40,
          backgroundColor: 'rgba(10,12,10,0.78)',
          borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12,
          alignItems: 'center',
        }}>
          <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 }}>
            {scanning ? 'CAMERA → RESULT' : 'SCAN SESSION'}
          </Text>
          <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '800', marginTop: 2 }}>
            {formatMs(elapsedMs)}
          </Text>
          <Text style={{ color: 'rgba(22,163,89,1)', fontSize: 11, fontWeight: '600', marginTop: 2, textAlign: 'center' }}>
            {scanning ? (progressLabel || 'Analyzing…') : 'Tap Capture Now when the label is sharp'}
          </Text>
        </View>
      ) : null}

      {detectedText && charCount > 0 ? (
        <View style={{
          position: 'absolute', bottom: 200, left: 40, right: 40,
          backgroundColor: 'rgba(10,12,10,0.75)',
          borderRadius: 12, padding: 10,
        }}>
          <Text style={{ color: 'rgba(22,163,89,1)', fontSize: 10, fontWeight: '700', marginBottom: 3 }}>
            DETECTED TEXT ({charCount} chars)
          </Text>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11 }} numberOfLines={2}>
            {detectedText}
          </Text>
        </View>
      ) : null}
    </>
  );
}

export function ScanDebugLiveElapsed({ ms }: { ms: number }) {
  if (!SCAN_DEBUG_ENABLED || ms <= 0) return null;
  return (
    <Text className="text-white text-3xl font-extrabold tracking-tight">
      {formatMs(ms)}
    </Text>
  );
}

export function ScanDebugFailureDetails({ latency }: { latency: ScanLatency | null }) {
  if (!SCAN_DEBUG_ENABLED || !latency) return null;
  return (
    <View className="mt-2 gap-0.5">
      <Text className="text-foreground text-xs font-bold">
        Camera → result: {formatMs(latency.sessionMs)}
      </Text>
      <Text className="text-muted-foreground text-[10px]">
        detect {formatMs(latency.detectWaitMs)} · capture {formatMs(latency.captureMs)} · first stage {formatMs(latency.timeToFirstStageMs)} · pipeline {formatMs(latency.pipelineMs)}
      </Text>
      <Text className="text-muted-foreground text-[10px] leading-relaxed mt-0.5">
        {bottleneckHint(latency)}
      </Text>
    </View>
  );
}

function LatencyRow({ label, value, ms }: { label: string; value?: string; ms?: number | null }) {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text className="text-muted-foreground text-xs flex-1 pr-3">{label}</Text>
      <Text
        style={{ fontSize: 12, fontWeight: '700', color: value ? undefined : toneForMs(ms ?? 0) }}
        className={value ? 'text-foreground' : undefined}
      >
        {value ?? formatMs(ms)}
      </Text>
    </View>
  );
}

/** Combined captured-frame + latency block on the report. */
export function ScanDebugReportSection({
  imageBase64,
  latency,
}: {
  imageBase64: string | null;
  latency: ScanLatency | null;
}) {
  if (!SCAN_DEBUG_ENABLED || (!imageBase64 && !latency)) return null;

  const sizeKb = imageBase64 ? Math.round((imageBase64.length * 0.75) / 1024) : null;

  return (
    <View className="px-5 mb-5">
      <View className="flex-row items-center gap-2 mb-3">
        <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
          <ScanLineIcon size={13} className="text-primary" />
        </View>
        <Text className="text-foreground text-sm font-bold tracking-tight">Debug</Text>
        <Text className="text-muted-foreground text-[10px] ml-auto">
          {latency ? formatMs(latency.sessionMs) : sizeKb != null ? `${sizeKb} KB` : ''}
        </Text>
      </View>

      <View className="bg-card rounded-2xl overflow-hidden">
        {imageBase64 ? (
          <>
            <Image
              source={{ uri: `data:image/jpeg;base64,${imageBase64}` }}
              style={{ width: '100%', height: 220 }}
              resizeMode="contain"
            />
            <Text className="text-muted-foreground text-[10px] px-3 py-2">
              JPEG sent to Vision OCR{sizeKb != null ? ` · ${sizeKb} KB` : ''}. Check lighting, crop, and whether the label is readable.
            </Text>
          </>
        ) : null}

        {latency ? (
          <View className="p-4" style={imageBase64 ? { borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' } : undefined}>
            <View className="flex-row items-center gap-1.5 mb-1">
              <ClockIcon size={12} className="text-primary" />
              <Text className="text-foreground text-xs font-bold">Scanner latency</Text>
            </View>
            <Text className="text-foreground text-2xl font-extrabold tracking-tight">
              {formatMs(latency.sessionMs)}
            </Text>
            <Text className="text-muted-foreground text-[10px] mb-3">
              Camera pointed → report received
            </Text>
            <LatencyRow label="Time before Capture Now" ms={latency.detectWaitMs} />
            <LatencyRow label="API health check" ms={latency.healthCheckMs} />
            <LatencyRow label="Capture + JPEG compress" ms={latency.captureMs} />
            <LatencyRow label="JPEG payload" value={`${latency.payloadKb} KB`} />
            <LatencyRow label="Time to first pipeline stage (TTFB)" ms={latency.timeToFirstStageMs} />
            <LatencyRow label="Pipeline after first stage" ms={latency.pipelineMs} />
            <LatencyRow label="Analysis only (health + capture + API)" ms={latency.analysisMs} />
            {latency.serverTotalMs != null ? (
              <LatencyRow label="Server-reported pipeline total" ms={latency.serverTotalMs} />
            ) : null}
            {latency.slowestServerStage ? (
              <LatencyRow
                label={`Slowest server stage (${latency.slowestServerStage.name})`}
                ms={latency.slowestServerStage.ms}
              />
            ) : null}
            {latency.stages.length > 0 ? (
              <View className="mt-2 pt-2" style={{ borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.06)' }}>
                <Text className="text-muted-foreground text-[10px] uppercase tracking-wider mb-1.5">SSE stages</Text>
                {latency.stages.map((stage, i) => (
                  <View key={`${stage.name}-${i}`} className="flex-row items-center justify-between py-0.5">
                    <Text className="text-muted-foreground text-[10px] flex-1 pr-2" numberOfLines={1}>
                      {stage.label} ({stage.status})
                    </Text>
                    <Text className="text-muted-foreground text-[10px]">{formatMs(stage.atMs)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text className="text-foreground text-xs leading-relaxed mt-3">
              {bottleneckHint(latency)}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function ScanDebugErrorExtras({
  imageBase64,
  latency,
}: {
  imageBase64: string | null;
  latency: ScanLatency | null;
}) {
  if (!SCAN_DEBUG_ENABLED) return null;
  return (
    <>
      {imageBase64 ? (
        <Image
          source={{ uri: `data:image/jpeg;base64,${imageBase64}` }}
          style={{ width: '100%', height: 160, borderRadius: 12 }}
          resizeMode="contain"
        />
      ) : null}
      {latency ? (
        <Text className="text-muted-foreground text-xs text-center">
          Camera → result {formatMs(latency.sessionMs)} · analysis {formatMs(latency.analysisMs)}
        </Text>
      ) : null}
    </>
  );
}
