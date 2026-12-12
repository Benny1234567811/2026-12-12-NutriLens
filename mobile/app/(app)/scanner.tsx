import { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Pressable,
  Image,
  ScrollView,
  ActivityIndicator,
  FlatList,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { fetch as expoFetch } from 'expo/fetch';
import {
  ScanLineIcon, LanguagesIcon, ShieldCheckIcon, LeafIcon,
  ChevronDownIcon, ZapIcon, CheckIcon, AlertTriangleIcon,
  ClockIcon, CrownIcon, CameraIcon, UserIcon,
  BugIcon, MessageSquareIcon, CameraOffIcon, RefreshCwIcon,
  SunIcon, MoonIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { useApp, useAuth, useTheme } from '@/src/hooks';
import {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  buildPreferredLanguages,
  getPrimaryLanguage,
  parseLanguageList,
  localizedScanName,
} from '@/src/lib/languages';
import { set as setPipelineCache } from '@/src/lib/pipelineCache';
import { slowestServerStage, type ClientStageMark, type ScanLatency } from '@/src/lib/scanLatency';
import {
  ScanDebugCameraHud,
  ScanDebugLiveElapsed,
  ScanDebugFailureDetails,
  debugElapsedSuffix,
} from '@/src/debug';

// ── Icon cssInterop ────────────────────────────────────────────────────
const iconList = [
  ScanLineIcon, LanguagesIcon, ShieldCheckIcon, LeafIcon,
  ChevronDownIcon, ZapIcon, CheckIcon, AlertTriangleIcon,
  ClockIcon, CrownIcon, CameraIcon, UserIcon,
  BugIcon, MessageSquareIcon, CameraOffIcon, RefreshCwIcon,
  SunIcon, MoonIcon,
];
iconList.forEach((icon) =>
  cssInterop(icon, { className: { target: 'style', nativeStyleToProp: { color: true } } })
);

// ── Constants ──────────────────────────────────────────────────────────
const MAX_FRAME_DIMENSION = 1024;      // Resize long edge to this many px before upload
const FRAME_JPEG_QUALITY = 0.6;        // JPEG compression quality for dispatched frames

const ACTIVE_FILTERS = [
  { id: 'keto', label: 'Keto', icon: 'flame', active: false },
  { id: 'halal', label: 'No Pork', icon: 'shield', active: true },
  { id: 'clean', label: 'Clean', icon: 'leaf', active: true },
  { id: 'natural', label: 'Natural', icon: 'sparkles', active: false },
];

const LANGUAGES = SUPPORTED_LANGUAGES;

const VERDICT_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  green: { bg: 'rgba(22,163,89,0.12)', text: 'rgba(22,163,89,1)', dot: 'rgba(22,163,89,1)' },
  yellow: { bg: 'rgba(234,179,8,0.12)', text: 'rgba(202,138,4,1)', dot: 'rgba(234,179,8,1)' },
  red: { bg: 'rgba(220,38,38,0.12)', text: 'rgba(220,38,38,1)', dot: 'rgba(220,38,38,1)' },
};

function DietFilterIcon({ name, size, color }: { name: string; size: number; color: string }) {
  switch (name) {
    case 'flame': return <ZapIcon size={size} color={color} />;
    case 'shield': return <ShieldCheckIcon size={size} color={color} />;
    case 'leaf': return <LeafIcon size={size} color={color} />;
    default: return <ScanLineIcon size={size} color={color} />;
  }
}

// ── Animated scanning line overlay ─────────────────────────────────────
function ScanOverlay({ scanning, elapsedMs, progressLabel }: {
  scanning: boolean;
  elapsedMs: number;
  progressLabel: string | null;
}) {
  const [yPos, setYPos] = useState(0.25);

  useEffect(() => {
    if (!scanning) return;
    const interval = setInterval(() => {
      setYPos((prev) => {
        const next = prev + 0.015;
        return next > 0.75 ? 0.25 : next;
      });
    }, 30);
    return () => clearInterval(interval);
  }, [scanning]);

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} pointerEvents="none">
      {/* Corner guides */}
      <View style={{
        position: 'absolute', top: 48, left: 28,
        width: 42, height: 42,
        borderTopWidth: 3, borderLeftWidth: 3,
        borderColor: 'rgba(22,163,89,0.7)', borderTopLeftRadius: 14,
      }} />
      <View style={{
        position: 'absolute', top: 48, right: 28,
        width: 42, height: 42,
        borderTopWidth: 3, borderRightWidth: 3,
        borderColor: 'rgba(22,163,89,0.7)', borderTopRightRadius: 14,
      }} />
      <View style={{
        position: 'absolute', bottom: 180, left: 28,
        width: 42, height: 42,
        borderBottomWidth: 3, borderLeftWidth: 3,
        borderColor: 'rgba(22,163,89,0.7)', borderBottomLeftRadius: 14,
      }} />
      <View style={{
        position: 'absolute', bottom: 180, right: 28,
        width: 42, height: 42,
        borderBottomWidth: 3, borderRightWidth: 3,
        borderColor: 'rgba(22,163,89,0.7)', borderBottomRightRadius: 14,
      }} />

      <ScanDebugCameraHud
        scanning={scanning}
        elapsedMs={elapsedMs}
        progressLabel={progressLabel}
        detectedText={null}
        charCount={0}
      />

      {/* Pulsing scan line */}
      {scanning && (
        <View style={{
          position: 'absolute', left: 24, right: 24,
          top: `${yPos * 100}%`,
          height: 2,
          backgroundColor: 'rgba(22,163,89,0.9)',
          shadowColor: 'rgba(22,163,89,1)',
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: 0.9,
          shadowRadius: 12,
        }} />
      )}

    </View>
  );
}

// ── Main Scanner Screen ────────────────────────────────────────────────
export default function ScannerScreen() {
  const { client } = useApp();
  const { user } = useAuth();
  const { isDark, setColorScheme } = useTheme();
  const isFocused = useIsFocused();
  const queryClient = useQueryClient();
  const cameraRef = useRef<CameraView>(null);

  // Camera permissions (expo-camera — works on web + native)
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraReady, setIsCameraReady] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const [scanFailed, setScanFailed] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState(
    ACTIVE_FILTERS.map((f) => ({ ...f }))
  );
  const [selectedLang, setSelectedLang] = useState(DEFAULT_LANGUAGE);
  const [langPickerOpen, setLangPickerOpen] = useState(false);

  const isCapturingRef = useRef(false);        // one takePictureAsync in flight at a time
  const scanningRef = useRef(false);
  const sessionStartRef = useRef<number | null>(null);
  const analysisStartRef = useRef<number | null>(null);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [lastScanLatency, setLastScanLatency] = useState<ScanLatency | null>(null);

  const { data: recentScans, isFetching } = useQuery({
    queryKey: ['recent-scans'],
    queryFn: async () => {
      const { data, error } = await client
        .from('scans')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw new Error(error.message || 'Failed to load recent scans');
      return data ?? [];
    },
  });

  const { data: userProfile } = useQuery({
    queryKey: ['food-profile', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await client
        .from('food_profiles')
        .select('*')
        .eq('user_id', user.id);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!user?.id,
  });

  useEffect(() => {
    if (!userProfile) return;
    setSelectedLang(getPrimaryLanguage(userProfile.preferred_languages_json, DEFAULT_LANGUAGE));
  }, [userProfile]);

  // ── Persist dietary shield toggles to the database ────────────────────
  const syncFiltersMutation = useMutation({
    mutationFn: async (filters: typeof activeFilters) => {
      if (!user?.id) return;
      const activeIds = filters.filter((f) => f.active).map((f) => f.id);
      const lifestyleDiets = activeIds.filter((id) => ['keto', 'halal'].includes(id));
      const ingredientPrefs = activeIds.filter((id) => ['clean', 'natural'].includes(id));

      const now = new Date().toISOString();
      const existing = userProfile;
      if (existing) {
        await client.from('food_profiles').update({
          lifestyle_diets_json: lifestyleDiets,
          ingredient_preferences_json: ingredientPrefs,
          updated_at: now,
        } as any).eq('user_id', user.id);
      } else {
        await client.from('food_profiles').insert({
          id: crypto.randomUUID(),
          user_id: user.id,
          health_goals_json: [],
          medical_conditions_json: [],
          food_allergies_json: [],
          lifestyle_diets_json: lifestyleDiets,
          religious_preferences_json: [],
          ingredient_preferences_json: ingredientPrefs,
          preferred_languages_json: buildPreferredLanguages(selectedLang),
          strictness: 'balanced',
        } as any);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['food-profile', user?.id] });
    },
  });

  const saveLanguageMutation = useMutation({
    mutationFn: async (langId: string) => {
      if (!user?.id) return;
      const preferred = buildPreferredLanguages(
        langId,
        parseLanguageList(userProfile?.preferred_languages_json)
      );
      const now = new Date().toISOString();
      if (userProfile) {
        const { error } = await client.from('food_profiles').update({
          preferred_languages_json: preferred,
          updated_at: now,
        } as any).eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await client.from('food_profiles').insert({
          id: crypto.randomUUID(),
          user_id: user.id,
          health_goals_json: [],
          medical_conditions_json: [],
          food_allergies_json: [],
          lifestyle_diets_json: [],
          religious_preferences_json: [],
          ingredient_preferences_json: [],
          preferred_languages_json: preferred,
          strictness: 'balanced',
        } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['food-profile', user?.id] });
    },
  });

  const selectLanguage = (langId: string) => {
    setSelectedLang(langId);
    setLangPickerOpen(false);
    saveLanguageMutation.mutate(langId);
  };

  const toggleFilter = (id: string) => {
    setActiveFilters((prev) => {
      const updated = prev.map((f) => (f.id === id ? { ...f, active: !f.active } : f));
      syncFiltersMutation.mutate(updated);
      return updated;
    });
  };

  // ── Compress & resize a captured frame before dispatch ──────────────
  //
  // Uses expo-image-manipulator to downscale the long edge to 1024px and re-encode
  // as JPEG at quality 0.6. This keeps every network payload small and bounded,
  // which is the single biggest lever on scanner latency. If manipulation fails,
  // we fall back to the raw base64 so a capture is never silently dropped.
  const prepareFrameForDispatch = useCallback(async (photo: { uri: string; base64?: string | null }, quality: number) => {
    try {
      const manip = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: MAX_FRAME_DIMENSION, height: MAX_FRAME_DIMENSION } }],
        { compress: FRAME_JPEG_QUALITY, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manip?.base64) {
        return manip.base64;
      }
    } catch (err) {
      console.warn('[scanner] Frame resize failed, using raw capture:', err.message);
    }
    return photo?.base64 ?? null;
  }, []);

  const waitWhile = (predicate: () => boolean, timeoutMs: number) =>
    new Promise<boolean>((resolve) => {
      const started = Date.now();
      const tick = () => {
        if (!predicate()) {
          resolve(true);
          return;
        }
        if (Date.now() - started >= timeoutMs) {
          resolve(false);
          return;
        }
        setTimeout(tick, 80);
      };
      tick();
    });

  // Button-only capture: wait if a previous tap is still finishing, then retry.
  const captureAnalysisFrame = useCallback(async (): Promise<string | null> => {
    const cameraReady = await waitWhile(
      () => !cameraRef.current || isCapturingRef.current,
      3000
    );
    if (!cameraReady || !cameraRef.current) {
      console.warn('[scanner] 📷 Camera not ready for analysis capture');
      return null;
    }
    await new Promise((r) => setTimeout(r, 200));

    const attempts = [
      { base64: false, skipProcessing: true, quality: 0.4 },
      { base64: false, skipProcessing: false, quality: 0.5 },
      { base64: true, skipProcessing: false, quality: 0.5 },
    ] as const;

    isCapturingRef.current = true;
    try {
      for (let i = 0; i < attempts.length; i++) {
        try {
          const photo = await cameraRef.current.takePictureAsync(attempts[i]);
          const encoded = await prepareFrameForDispatch(photo, FRAME_JPEG_QUALITY);
          if (encoded) {
            console.log(
              `[scanner] 📷 Analysis frame ready (attempt ${i + 1}), ${Math.round(encoded.length * 0.75 / 1024)}KB`
            );
            return encoded;
          }
          console.warn(
            `[scanner] 📷 Attempt ${i + 1} produced no JPEG (uri=${!!photo?.uri} base64=${!!photo?.base64})`
          );
        } catch (err: any) {
          console.warn(`[scanner] 📷 Attempt ${i + 1} failed:`, err?.message);
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      return null;
    } finally {
      isCapturingRef.current = false;
    }
  }, [prepareFrameForDispatch]);

  // ── Full analysis trigger ────────────────────────────────────────────
  const triggerFullAnalysis = async () => {
    if (scanningRef.current) return;
    const t0 = Date.now();
    analysisStartRef.current = t0;
    sessionStartRef.current = t0;
    scanningRef.current = true;
    setScanning(true);
    setScanFailed(false);
    setScanError(null);
    setLastScanLatency(null);

    const API_URL = process.env.EXPO_PUBLIC_API_URL;

    // Pre-flight: validate API URL
    if (!API_URL) {
      console.error('[scanner] ❌ EXPO_PUBLIC_API_URL is not configured');
      scanningRef.current = false;
      setScanning(false);
      setScanFailed(true);
      setScanError('API server is not configured. Please set EXPO_PUBLIC_API_URL in your environment variables.');
      return;
    }

    // Pre-flight: check API health
    const tHealth0 = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const healthRes = await fetch(`${API_URL}/health`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!healthRes.ok) {
        console.warn(`[scanner] ⚠️ API health check returned ${healthRes.status}`);
      }
    } catch (err: any) {
      console.error(`[scanner] ❌ API unreachable at ${API_URL}:`, err.message);
      scanningRef.current = false;
      setScanning(false);
      setScanFailed(true);
      setScanError(`Cannot reach the analysis server. Please check your internet connection and try again.`);
      return;
    }
    const healthCheckMs = Date.now() - tHealth0;

    // Capture a high-quality photo for the full analysis
    const tCapture0 = Date.now();
    const imageBase64 = await captureAnalysisFrame();
    const captureMs = Date.now() - tCapture0;

    if (!imageBase64) {
      scanningRef.current = false;
      setScanning(false);
      setScanFailed(true);
      setScanError('Could not capture an image. Hold the label steady and tap Try Again.');
      return;
    }

    const payloadKb = Math.round(imageBase64.length * 0.75 / 1024);

    const preferredLanguages = buildPreferredLanguages(
      selectedLang,
      parseLanguageList(userProfile?.preferred_languages_json)
    );
    const profilePayload = userProfile ? {
      healthGoals: userProfile.health_goals_json ?? [],
      medicalConditions: userProfile.medical_conditions_json ?? [],
      foodAllergies: userProfile.food_allergies_json ?? [],
      lifestyleDiets: userProfile.lifestyle_diets_json ?? [],
      religiousPreferences: userProfile.religious_preferences_json ?? [],
      ingredientPreferences: userProfile.ingredient_preferences_json ?? {},
      preferredLanguages,
      strictness: userProfile.strictness ?? 'moderate',
      country: userProfile.country ?? null,
    } : null;

    // ── FAST-PATH: try barcode detection → Open Food Facts via SSE ──
    // The streaming endpoint emits live progress AND performs a barcode
    // fast-path internally. Use it for both progress and the OFF shortcut.
    const body = {
      imageBase64,
      userId: user?.id || null,
      profile: profilePayload,
      preferredLanguages,
    };

    const stageMarks: ClientStageMark[] = [];
    let timeToFirstStageMs: number | null = null;
    const tStream0 = Date.now();

    const recordStageEvent = (event: { stage?: string; label?: string; status?: string }) => {
      const atMs = Date.now() - t0;
      if (timeToFirstStageMs == null) timeToFirstStageMs = Date.now() - tStream0;
      stageMarks.push({
        name: event.stage || 'stage',
        label: event.label || event.stage || 'stage',
        status: event.status || 'update',
        atMs,
      });
      setProgressLabel(event.label || event.stage || null);
      console.log(`[scanner] ⚙️ ${event.label} (${event.status}) +${atMs}ms`);
    };

    const finishLatency = (resultData?: any): ScanLatency => {
      const analysisMs = Date.now() - t0;
      const sessionStart = sessionStartRef.current || t0;
      const streamMs = Date.now() - tStream0;
      const pipelineMs = timeToFirstStageMs == null
        ? streamMs
        : Math.max(0, streamMs - timeToFirstStageMs);
      const serverTiming = resultData?.timing as Record<string, number> | undefined;
      const latency: ScanLatency = {
        detectWaitMs: Math.max(0, t0 - sessionStart),
        healthCheckMs,
        captureMs,
        payloadKb,
        timeToFirstStageMs,
        pipelineMs,
        analysisMs,
        sessionMs: Date.now() - sessionStart,
        stages: stageMarks,
        slowestServerStage: slowestServerStage(serverTiming),
        serverTotalMs: serverTiming?.total ?? resultData?.serverTotalMs ?? null,
      };
      console.log('[scanner] ⏱️ latency', JSON.stringify(latency));
      setLastScanLatency(latency);
      return latency;
    };

    try {
      setProgressLabel('Detecting barcode…');
      const response = await expoFetch(`${API_URL}/ndie/analyze/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        throw new Error('Streaming endpoint unavailable');
      }

      // 🔴 Hermes (native iOS/Android) does NOT provide `ReadableStream`/`body.getReader()`.
      // Use expo/fetch's native-safe async reader instead — `getResponseReader()` yields
      // successive chunks WITHOUT touching the ReadableStream web global. We keep a web
      // fallback (`body.getReader()`) so the same code also works in the Expo Web preview.
      interface ChunkReader {
        readNext(): Promise<{ done: boolean; value?: Uint8Array }>;
      }
      const nativeReader = (response as any).getResponseReader?.() as ChunkReader | undefined;
      const webReader = (response as any).body?.getReader?.();

      let buffer = '';
      let finalResult: any = null;
      let eof = false;

      const consumeChunk = (chunk: Uint8Array) => {
        buffer += new TextDecoder().decode(chunk, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          if (!block.startsWith('data: ')) continue;
          try {
            const event = JSON.parse(block.slice(6));
            if (event.type === 'stage') {
              recordStageEvent(event);
            } else if (event.type === 'result') {
              finalResult = event;
            } else if (event.type === 'error') {
              throw new Error(event.detail || 'Analysis failed');
            }
          } catch (e: any) {
            if (e?.message && e.message !== 'Analysis failed') throw e;
            // ignore malformed fragments
          }
        }
      };

      // Native path (Hermes-safe): `getResponseReader().readNext()` returns Uint8Array chunks.
      if (nativeReader) {
        while (!eof) {
          const step = await nativeReader.readNext();
          if (step.done) break;
          if (step.value) consumeChunk(step.value);
        }
      }
      // Web fallback (Expo Web preview only, where ReadableStream exists).
      else if (webReader) {
        const decoder = new TextDecoder();
        while (!eof) {
          const step = await webReader.read();
          if (step.done) break;
          buffer += decoder.decode(step.value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            if (!block.startsWith('data: ')) continue;
            try {
              const event = JSON.parse(block.slice(6));
              if (event.type === 'stage') {
                recordStageEvent(event);
              } else if (event.type === 'result') {
                finalResult = event;
              } else if (event.type === 'error') {
                throw new Error(event.detail || 'Analysis failed');
              }
            } catch (e: any) {
              if (e?.message && e.message !== 'Analysis failed') throw e;
            }
          }
        }
      } else {
        // No streaming reader available: request the non-streaming JSON endpoint as a fallback.
        const fallbackRes = await fetch(`${API_URL}/ndie/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const fallbackJson = await fallbackRes.json();
        if (!fallbackJson?.success) {
          throw new Error(fallbackJson?.detail || 'Analysis failed');
        }
        finalResult = {
          type: 'result',
          success: true,
          data: fallbackJson.data,
          scanId: fallbackJson.scanId || fallbackJson.data?.context?.scanId,
        };
      }

      if (!finalResult || !finalResult.success) {
        throw new Error(finalResult?.detail || 'Could not complete analysis');
      }

      const scanId = finalResult.scanId || finalResult.data?.context?.scanId;
      const latency = finishLatency(finalResult.data);
      console.log(`[scanner] ✅ Pipeline completed — scanId: ${scanId}`);
      console.log(`[scanner] ⏱️ Total analysis time: ${latency.analysisMs}ms (session ${latency.sessionMs}ms)`);
      scanningRef.current = false;
      setScanning(false);
      setProgressLabel(null);
      if (scanId) {
        setPipelineCache(scanId, finalResult.data, imageBase64, latency);
        router.push('/report/' + scanId);
      } else {
        setScanFailed(true);
        setScanError('Could not identify this product. Please try again.');
      }
    } catch (err: any) {
      const latency = finishLatency();
      console.error(`[scanner] 💥 Pipeline error after ${latency.analysisMs}ms: ${err.name} — ${err.message}`);

      setScanning(false);
      scanningRef.current = false;
      setProgressLabel(null);
      setScanFailed(true);

      if (err.name === 'AbortError') {
        setScanError(`Analysis timed out after ${Math.round(latency.analysisMs / 1000)}s. Please try again with a stronger connection.`);
      } else if (err.message?.includes('Network') || err.message?.includes('fetch') || err.name === 'TypeError') {
        setScanError(`Cannot connect to the analysis server. Please check your internet connection.`);
      } else {
        setScanError(`${err.message || 'Analysis failed'}. Please try scanning again in good lighting.`);
      }
    }
  };


  const handleManualCapture = () => {
    triggerFullAnalysis();
  };

  useEffect(() => {
    if (!isFocused) return;
    const tick = () => {
      const start = sessionStartRef.current;
      if (!start) return;
      setLiveElapsedMs(Date.now() - start);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [isFocused, scanning, isCameraReady]);

  const activeCount = activeFilters.filter((f) => f.active).length;

  // ── Render camera viewport ───────────────────────────────────────────
  const renderCameraViewport = () => {
    // 1. Permission still loading
    if (!permission) {
      return (
        <View className="flex-1 items-center justify-center gap-4" style={{ backgroundColor: 'rgba(10,12,10,1)' }}>
          <ActivityIndicator size="large" color="rgba(22,163,89,1)" />
          <Text className="text-white/70 text-sm">Checking camera access…</Text>
        </View>
      );
    }

    // 2. Permission denied
    if (!permission.granted) {
      return (
        <View className="flex-1 items-center justify-center gap-5 px-10" style={{ backgroundColor: 'rgba(10,12,10,1)' }}>
          <View className="w-16 h-16 rounded-full items-center justify-center" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
            <CameraOffIcon size={30} color="rgba(255,255,255,0.6)" />
          </View>
          <Text className="text-white text-lg font-bold text-center">Camera Access Needed</Text>
          <Text className="text-white/60 text-sm text-center leading-relaxed">
            NutriLens needs camera access to scan food labels and give a dietary recommendation.
          </Text>
          <Pressable
            onPress={async () => {
              const result = await requestPermission();
              if (!result.granted) {
                Alert.alert('Camera Permission Required', 'Camera access was denied. Please enable it in your device Settings.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Open Settings', onPress: () => Linking.openSettings() },
                ]);
              }
            }}
            className="bg-primary rounded-xl py-3.5 px-8 active:scale-[0.98]"
          >
            <Text className="text-primary-foreground text-sm font-bold">Grant Camera Access</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openSettings()} className="flex-row items-center gap-1.5 active:opacity-60">
            <RefreshCwIcon size={12} color="rgba(255,255,255,0.5)" />
            <Text className="text-white/50 text-xs">Open Settings</Text>
          </Pressable>
        </View>
      );
    }

    // 3. Permission granted — live camera preview
    return (
      <View className="flex-1">
        <CameraView
          ref={cameraRef}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          facing="back"
          autofocus="on"
          active={isFocused}
          onCameraReady={() => {
            console.log('[scanner] 📹 Camera ready');
            setIsCameraReady(true);
          }}
        />

        {/* Scanning overlay with bounding box guides */}
        <ScanOverlay
          scanning={scanning}
          elapsedMs={liveElapsedMs}
          progressLabel={progressLabel}
        />

        {/* Bottom gradient */}
        <LinearGradient
          colors={['transparent', 'rgba(10,12,10,0.55)']}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 200 }}
        />

        {/* Top gradient */}
        <LinearGradient
          colors={['rgba(10,12,10,0.45)', 'transparent']}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 100 }}
        />

        {/* Center guidance */}
        <View className="flex-1 items-center justify-center px-8" pointerEvents="none">
          {scanning ? (
            <View className="items-center gap-3">
              <ActivityIndicator size="large" color="rgba(22,163,89,1)" />
              <Text className="text-white text-base font-bold tracking-tight text-center">
                NutriLens is analyzing your product
              </Text>
              <ScanDebugLiveElapsed ms={liveElapsedMs} />
              <Text className="text-white/80 text-sm text-center leading-relaxed">
                {progressLabel || 'Detecting product name, barcode, nutrition facts, and ingredients'}
              </Text>
            </View>
          ) : (
            <View className="items-center gap-4">
              <Text className="text-white text-2xl font-bold tracking-tight text-center leading-snug">
                {isCameraReady ? 'Line up the label' : 'Starting camera…'}
              </Text>
              <Text className="text-white/60 text-sm text-center leading-relaxed max-w-xs">
                {isCameraReady
                  ? 'Hold the ingredients list in the frame, then tap Capture Now.'
                  : 'Preparing the live camera feed…'}
              </Text>
            </View>
          )}
        </View>

        {/* Active shields badge */}
        {!scanning && (
          <View className="absolute top-28 self-center flex-row items-center gap-2 rounded-full px-4 py-2" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
            <ShieldCheckIcon size={14} color="rgba(22,163,89,1)" />
            <Text className="text-white text-xs font-semibold">{activeCount} dietary shields active</Text>
          </View>
        )}

        {/* Action buttons */}
        <View className="absolute bottom-0 left-0 right-0 px-6 pb-8 pt-4 gap-3">
          <View className="flex-row items-center justify-center gap-2">
            <View className="w-2 h-2 rounded-full" style={{ backgroundColor: isCameraReady ? 'rgba(22,163,89,1)' : 'rgba(234,179,8,1)' }} />
            <Text className="text-white/60 text-xs">
              {isCameraReady ? 'Camera ready — tap to scan' : 'Initializing…'}
            </Text>
          </View>

          <Pressable
            onPress={handleManualCapture}
            disabled={scanning || !isCameraReady}
            className="flex-row items-center justify-center gap-2 rounded-2xl py-4 active:scale-[0.98]"
            style={{ backgroundColor: scanning ? 'rgba(100,100,100,0.5)' : 'rgba(22,163,89,1)' }}
          >
            {scanning ? (
              <>
                <ActivityIndicator size="small" color="#ffffff" />
                <Text className="text-white text-base font-bold">{progressLabel || 'Analyzing…'}{debugElapsedSuffix(liveElapsedMs)}</Text>
              </>
            ) : (
              <>
                <CameraIcon size={20} color="#ffffff" />
                <Text className="text-white text-base font-bold">Capture Now</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    );
  };

  // ── Main return ──────────────────────────────────────────────────────
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* ── Top Toolbar ── */}
      <View className="px-5 pt-3 pb-2 gap-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="w-9 h-9 rounded-xl bg-primary items-center justify-center">
              <ScanLineIcon size={18} className="text-primary-foreground" />
            </View>
            <Text className="text-foreground text-lg font-bold tracking-tight">NutriLens</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => router.push('/feedback')}
              className="w-9 h-9 rounded-full items-center justify-center bg-card active:scale-[0.97]"
            >
              <MessageSquareIcon size={18} className="text-foreground" />
            </Pressable>
            <Pressable
              onPress={() => setColorScheme(isDark ? 'light' : 'dark')}
              className="w-9 h-9 rounded-full items-center justify-center bg-card active:scale-[0.97]"
            >
              {isDark ? (
                <SunIcon size={18} className="text-foreground" />
              ) : (
                <MoonIcon size={18} className="text-foreground" />
              )}
            </Pressable>
            <Pressable
              onPress={() => router.push('/profile-settings')}
              className="w-9 h-9 rounded-full items-center justify-center bg-card active:scale-[0.97]"
            >
              <UserIcon size={18} className="text-foreground" />
            </Pressable>
            <Pressable
              onPress={() => router.push('/paywall')}
              className="flex-row items-center gap-1.5 bg-primary/10 rounded-full px-3 py-1.5 active:scale-[0.97]"
            >
              <CrownIcon size={14} className="text-primary" />
              <Text className="text-primary text-xs font-bold">Premium</Text>
            </Pressable>
          </View>
        </View>

        {/* Diet filter toggles */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {activeFilters.map((filter) => {
            const isActive = filter.active;
            return (
              <Pressable
                key={filter.id}
                onPress={() => toggleFilter(filter.id)}
                className="flex-row items-center gap-1.5 rounded-full px-3 py-2 active:scale-[0.97]"
                style={{
                  backgroundColor: isActive ? 'rgba(22,163,89,1)' : 'rgba(0,0,0,0.06)',
                }}
              >
                <DietFilterIcon
                  name={filter.icon}
                  size={13}
                  color={isActive ? '#ffffff' : isDark ? 'rgba(160,160,160,1)' : 'rgba(100,100,100,1)'}
                />
                <Text
                  className="text-xs font-semibold"
                  style={{
                    color: isActive ? '#ffffff' : isDark ? 'rgba(160,160,160,1)' : 'rgba(100,100,100,1)',
                  }}
                >
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Language selector */}
        <View className="bg-card rounded-xl overflow-hidden">
          <Pressable
            onPress={() => setLangPickerOpen((open) => !open)}
            className="flex-row items-center justify-between px-4 py-3 active:scale-[0.98]"
          >
            <View className="flex-row items-center gap-3">
              <View className="w-9 h-9 rounded-lg bg-primary/10 items-center justify-center">
                <LanguagesIcon size={18} className="text-primary" />
              </View>
              <View>
                <Text className="text-muted-foreground text-xs">Translate to</Text>
                <Text className="text-foreground text-sm font-semibold">
                  {LANGUAGES.find((l) => l.id === selectedLang)?.nativeLabel}
                </Text>
              </View>
            </View>
            <ChevronDownIcon
              size={18}
              className="text-muted-foreground"
              style={{ transform: [{ rotate: langPickerOpen ? '180deg' : '0deg' }] }}
            />
          </Pressable>
          {langPickerOpen && (
            <View className="px-3 pb-3 gap-1.5">
              {LANGUAGES.map((lang) => {
                const isSelected = selectedLang === lang.id;
                return (
                  <Pressable
                    key={lang.id}
                    onPress={() => selectLanguage(lang.id)}
                    className="flex-row items-center justify-between rounded-lg px-3 py-2.5 active:scale-[0.98]"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(22,163,89,0.12)'
                        : 'transparent',
                    }}
                  >
                    <Text
                      className="text-sm font-semibold"
                      style={{
                        color: isSelected
                          ? 'rgba(22,163,89,1)'
                          : isDark ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.75)',
                      }}
                    >
                      {lang.nativeLabel}
                    </Text>
                    {isSelected && <CheckIcon size={14} className="text-primary" />}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* ── Camera Viewport — full-bleed live preview ── */}
      <View className="flex-1" style={{ backgroundColor: 'rgba(10,12,10,1)' }}>
        {renderCameraViewport()}
      </View>

      {/* ── Scan Failure Banner ── */}
      {scanFailed && (
        <View className="px-5 pt-3">
          <View className="rounded-2xl p-4 flex-row items-start gap-3" style={{ backgroundColor: 'rgba(220,38,38,0.08)' }}>
            <View className="w-8 h-8 rounded-lg items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(220,38,38,0.15)' }}>
              <AlertTriangleIcon size={16} className="text-destructive" />
            </View>
            <View className="flex-1">
              <Text className="text-foreground text-sm font-bold mb-1">Scan Failed</Text>
              <Text className="text-muted-foreground text-xs leading-relaxed">{scanError || 'Unable to read the label. Please try again.'}</Text>
              <ScanDebugFailureDetails latency={lastScanLatency} />
              <View className="flex-row gap-2 mt-3">
                <Pressable onPress={handleManualCapture} className="bg-primary rounded-lg px-4 py-2 active:scale-[0.97]">
                  <Text className="text-primary-foreground text-xs font-bold">Try Again</Text>
                </Pressable>
                <Pressable onPress={() => router.push('/feedback')} className="flex-row items-center gap-1.5 rounded-lg px-4 py-2 active:scale-[0.97]" style={{ backgroundColor: 'rgba(0,0,0,0.05)' }}>
                  <BugIcon size={12} className="text-muted-foreground" />
                  <Text className="text-muted-foreground text-xs font-semibold">Report Issue</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* ── Recent Scans Strip ── */}
      <View className="px-5 pt-4 pb-6">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center gap-2">
            <ClockIcon size={16} className="text-muted-foreground" />
            <Text className="text-foreground text-sm font-semibold">Recent Scans</Text>
          </View>
          <Text className="text-muted-foreground text-xs">{recentScans?.length ?? 0} items</Text>
        </View>
        <FlatList
          horizontal
          data={recentScans}
          keyExtractor={(item: any) => String(item.id)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12 }}
          renderItem={({ item }: any) => {
            const decision = item.decision || item.verdict || 'yellow';
            const vc = VERDICT_COLORS[decision] || VERDICT_COLORS.yellow;
            const badgeText = item.decision_label_en || decision.toUpperCase();
            return (
              <Pressable
                onPress={() => router.push('/report/' + item.id)}
                className="active:scale-[0.97]"
                style={{ width: 160 }}
              >
                <View className="rounded-2xl overflow-hidden">
                  <Image
                    source={{ uri: item.image_url }}
                    style={{ width: '100%', height: 100 }}
                    resizeMode="cover"
                  />
                  <View style={{ position: 'absolute', top: 8, right: 8, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: vc.bg }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: vc.text }}>{badgeText}</Text>
                  </View>
                </View>
                <Text numberOfLines={1} className="text-foreground text-sm font-semibold mt-2">{localizedScanName(item, selectedLang)}</Text>
                <Text numberOfLines={1} className="text-muted-foreground text-xs">{item.brand}</Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            !isFetching ? <Text className="text-muted-foreground text-sm">No scans yet</Text> : null
          }
        />
      </View>
    </SafeAreaView>
  );
}
