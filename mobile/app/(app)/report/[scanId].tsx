import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ChevronLeftIcon,
  CheckIcon,
  AlertTriangleIcon,
  XCircleIcon,
  ShieldCheckIcon,
  BeakerIcon,
  TrendingUpIcon,
  InfoIcon,
  LightbulbIcon,
  HeartIcon,
  TargetIcon,
  GlobeIcon,
  BookOpenIcon,
  ShareIcon,
  ClockIcon,
  ZapIcon,
  ChevronDownIcon,
  BookmarkIcon,
  DownloadIcon,
  BugIcon,
  ThumbsUpIcon,
  ScanLineIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { useAuth, useTheme } from '@/src/hooks';
import { get as getPipelineCache, getImage as getCapturedImage, getLatency as getScanLatency } from '@/src/lib/pipelineCache';
import { type ScanLatency } from '@/src/lib/scanLatency';
import { ScanDebugReportSection, ScanDebugErrorExtras } from '@/src/debug';

const icons = [
  ChevronLeftIcon, CheckIcon, AlertTriangleIcon, XCircleIcon,
  ShieldCheckIcon, BeakerIcon, TrendingUpIcon,
  InfoIcon, LightbulbIcon, HeartIcon, TargetIcon, GlobeIcon,
  BookOpenIcon, ShareIcon, ClockIcon, ZapIcon, ChevronDownIcon,
  BookmarkIcon, DownloadIcon, BugIcon, ThumbsUpIcon, ScanLineIcon,
];
icons.forEach((icon) =>
  cssInterop(icon, { className: { target: 'style', nativeStyleToProp: { color: true } } })
);

const STATUS_CONFIG: Record<string, any> = {
  recommended: {
    ringColor: 'rgba(22,163,89,1)', bgColor: 'rgba(22,163,89,1)',
    label: 'Recommended', Icon: CheckIcon,
    gradientColors: ['rgba(22,163,89,0.15)', 'rgba(22,163,89,0.0)'] as [string, string],
  },
  use_caution: {
    ringColor: 'rgba(234,179,8,1)', bgColor: 'rgba(234,179,8,1)',
    label: 'Use Caution', Icon: AlertTriangleIcon,
    gradientColors: ['rgba(234,179,8,0.15)', 'rgba(234,179,8,0.0)'] as [string, string],
  },
  not_recommended: {
    ringColor: 'rgba(220,38,38,1)', bgColor: 'rgba(220,38,38,1)',
    label: 'Not Recommended', Icon: XCircleIcon,
    gradientColors: ['rgba(220,38,38,0.15)', 'rgba(220,38,38,0.0)'] as [string, string],
  },
  unclear_label: {
    ringColor: 'rgba(107,114,128,1)', bgColor: 'rgba(107,114,128,1)',
    label: 'Unclear Label', Icon: ScanLineIcon,
    gradientColors: ['rgba(107,114,128,0.15)', 'rgba(107,114,128,0.0)'] as [string, string],
  },
};

const CONFIDENCE_CONFIG: Record<string, any> = {
  high: { color: 'rgba(22,163,89,1)', bgColor: 'rgba(22,163,89,0.1)', label: 'High Confidence' },
  medium: { color: 'rgba(234,179,8,1)', bgColor: 'rgba(234,179,8,0.1)', label: 'Medium Confidence' },
  low: { color: 'rgba(220,38,38,1)', bgColor: 'rgba(220,38,38,0.1)', label: 'Low Confidence' },
};

const VERDICT_COLORS: Record<string, any> = {
  safe: { dot: 'rgba(22,163,89,1)', bg: 'rgba(22,163,89,0.08)' },
  caution: { dot: 'rgba(234,179,8,1)', bg: 'rgba(234,179,8,0.08)' },
  warning: { dot: 'rgba(249,115,22,1)', bg: 'rgba(249,115,22,0.08)' },
  avoid: { dot: 'rgba(220,38,38,1)', bg: 'rgba(220,38,38,0.08)' },
  unknown: { dot: 'rgba(150,150,150,1)', bg: 'rgba(150,150,150,0.08)' },
};

const EVIDENCE_LEVEL_COLORS: Record<string, string> = {
  strong: 'rgba(22,163,89,1)',
  moderate: 'rgba(234,179,8,1)',
  limited: 'rgba(150,150,150,1)',
};

function SectionHeader({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <View className="flex-row items-center gap-2 mb-3">
      <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">{icon}</View>
      <Text className="text-foreground text-sm font-bold tracking-tight">{title}</Text>
      {subtitle ? <Text className="text-muted-foreground text-[10px] ml-auto">{subtitle}</Text> : null}
    </View>
  );
}

function IngredientHighlightRow({ item }: { item: any }) {
  const [expanded, setExpanded] = useState(false);
  const vc = VERDICT_COLORS[item.verdict] || VERDICT_COLORS.unknown;
  const hasDetail = (item.reasons?.length > 0 || item.warnings?.length > 0);

  return (
    <Pressable onPress={() => hasDetail && setExpanded(!expanded)} className="bg-card rounded-xl overflow-hidden active:scale-[0.99]" style={{ marginBottom: 8 }}>
      <View className="flex-row items-stretch">
        <View style={{ width: 3, backgroundColor: vc.dot }} />
        <View className="flex-1 p-3.5">
          <View className="flex-row items-center justify-between mb-1.5">
            <View className="flex-row items-center gap-2 flex-1 min-w-0">
              <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: vc.bg }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: vc.dot }}>{item.verdict?.toUpperCase()}</Text>
              </View>
              {item.riskLevel > 0 ? (
                <View className="flex-row items-center gap-1">
                  <View className="flex-row" style={{ gap: 1 }}>
                    {Array.from({ length: Math.min(item.riskLevel, 10) }).map((_, i) => (
                      <View key={i} className="w-1 h-3 rounded-full" style={{
                        backgroundColor: i < 3 ? 'rgba(22,163,89,1)' : i < 6 ? 'rgba(234,179,8,1)' : 'rgba(220,38,38,1)',
                      }} />
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
            {hasDetail ? (
              <ChevronDownIcon size={14} className="text-muted-foreground" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }} />
            ) : null}
          </View>
          <Text className="text-foreground text-sm font-semibold">{item.name}</Text>
          {expanded ? (
            <View className="mt-3 gap-2" style={{ borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)', paddingTop: 10 }}>
              {(item.reasons || []).map((r: string, i: number) => (
                <View key={i} className="flex-row items-start gap-2">
                  <InfoIcon size={12} className="text-muted-foreground" style={{ marginTop: 2 }} />
                  <Text className="text-muted-foreground text-xs flex-1 leading-relaxed">{r}</Text>
                </View>
              ))}
              {(item.warnings || []).map((w: string, i: number) => (
                <View key={`w-${i}`} className="flex-row items-start gap-2">
                  <AlertTriangleIcon size={12} style={{ color: 'rgba(220,38,38,1)', marginTop: 2 }} />
                  <Text className="text-xs flex-1 leading-relaxed" style={{ color: 'rgba(220,38,38,1)' }}>{w}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function EvidenceCard({ refItem }: { refItem: any }) {
  return (
    <View className="bg-card rounded-xl p-3.5" style={{ marginBottom: 6 }}>
      <View className="flex-row items-start gap-2 mb-1">
        <BookOpenIcon size={14} className="text-primary" style={{ marginTop: 1 }} />
        <View className="flex-1">
          <Text className="text-foreground text-sm font-semibold" numberOfLines={2}>{refItem.title}</Text>
        </View>
      </View>
      <View className="flex-row items-center gap-2 ml-6">
        <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'rgba(22,163,89,0.1)' }}>
          <Text style={{ fontSize: 9, fontWeight: '600', color: 'rgba(22,163,89,1)' }}>{(refItem.evidenceLevel || '').toUpperCase()}</Text>
        </View>
        <Text className="text-muted-foreground text-[10px]">{refItem.organization}</Text>
        {refItem.publicationDate ? <Text className="text-muted-foreground text-[10px]">{refItem.publicationDate}</Text> : null}
      </View>
    </View>
  );
}

function RegulatoryChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: color.replace('1)', '0.1)') }}>
      <Text style={{ fontSize: 9, fontWeight: '600', color }}>{label}: {value}</Text>
    </View>
  );
}

function BetterAlternativeCard({ alt }: { alt: any }) {
  return (
    <View className="bg-card rounded-2xl p-4 flex-row items-center gap-3" style={{ marginBottom: 8 }}>
      <View className="w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: 'rgba(22,163,89,0.1)' }}>
        <LightbulbIcon size={20} className="text-primary" />
      </View>
      <View className="flex-1">
        <Text className="text-foreground text-sm font-bold">{alt.name}</Text>
        <Text className="text-muted-foreground text-[10px]">{alt.brand}</Text>
        <Text className="text-muted-foreground text-xs mt-1 leading-relaxed">{alt.whyBetter}</Text>
        {(alt.dietCompatibility || []).length > 0 && (
          <View className="flex-row gap-1.5 mt-1.5 flex-wrap">
            {(alt.dietCompatibility || []).map((d: string) => (
              <View key={d} className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'rgba(22,163,89,0.1)' }}>
                <Text style={{ fontSize: 9, fontWeight: '600', color: 'rgba(22,163,89,1)' }}>{d}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function LearnMoreCard({ card }: { card: any }) {
  return (
    <View className="bg-card rounded-2xl p-4" style={{ marginBottom: 8 }}>
      <Text className="text-foreground text-sm font-bold mb-1.5">{card.title}</Text>
      <Text className="text-muted-foreground text-xs leading-relaxed">{card.body}</Text>
    </View>
  );
}

function RegulatoryItemRow({ item, isLast }: { item: any; isLast: boolean }) {
  const fdaColor = (item.fda || '').includes('Approved') ? 'rgba(22,163,89,1)'
    : (item.fda || '').includes('Review') ? 'rgba(234,179,8,1)' : 'rgba(150,150,150,1)';
  const efsaColor = (item.efsa || '').includes('Approved') || (item.efsa || '').includes('Recognized') ? 'rgba(22,163,89,1)'
    : (item.efsa || '').includes('Restricted') || (item.efsa || '').includes('Banned') ? 'rgba(220,38,38,1)' : 'rgba(150,150,150,1)';
  return (
    <View style={{ borderBottomWidth: isLast ? 0 : 1, borderBottomColor: 'rgba(0,0,0,0.05)', paddingBottom: 10, marginBottom: 10 }}>
      <Text className="text-foreground text-xs font-bold mb-1.5">{item.ingredient}{item.eNumber ? ` (${item.eNumber})` : ''}</Text>
      <View className="flex-row flex-wrap gap-1.5">
        <RegulatoryChip label="FDA" value={item.fda} color={fdaColor} />
        <RegulatoryChip label="EFSA" value={item.efsa} color={efsaColor} />
        <RegulatoryChip label="JECFA" value={item.jecfa} color="rgba(59,130,246,1)" />
      </View>
    </View>
  );
}

export default function PersonalDecisionReport() {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ scanId: string }>();
  const scanId = params.scanId || 'scan-1';

  const [result, setResult] = useState<any>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [scanLatency, setScanLatency] = useState<ScanLatency | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const API_URL = process.env.EXPO_PUBLIC_API_URL;

  const runPipeline = useCallback(async () => {
    const preview = getCapturedImage(scanId);
    if (preview) setCapturedImage(preview);
    const latency = getScanLatency(scanId);
    if (latency) setScanLatency(latency);

    // ── Check pipeline cache first ─────────────────────────────────
    const cached = getPipelineCache(scanId);
    if (cached) {
      console.log(`[report] 📦 Using cached pipeline result for ${scanId}`);
      setResult(cached);
      setIsLoading(false);
      return;
    }

    const t0 = Date.now();
    setIsLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000); // 45s timeout
    try {
      const response = await fetch(`${API_URL}/ndie/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scanId, userId: user?.id || null, persist: true }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const json = await response.json();
      if (!response.ok || !json.success) {
        console.error("[report] Backend returned:", JSON.stringify(json, null, 2));
        throw new Error(json.detail || json.error || "Scan Failed - Check console for details");
      }
      console.log(`[report] Pipeline completed in ${Date.now() - t0}ms`);
      setResult(json.data);
    } catch (err: any) {
      console.error(`[report] Pipeline error:`, err.message);
      if (err.name === 'AbortError') setError('The analysis is taking longer than expected. Please try again.');
      else if (err.message?.includes('Network') || err.message?.includes('fetch')) setError('Network connection appears unstable. Please check your connection.');
      else setError(err.message || 'This product could not be analyzed.');
    } finally {
      setIsLoading(false);
    }
  }, [scanId, user?.id, API_URL]);

  useEffect(() => { runPipeline(); }, [runPipeline]);

  const rec = result?.recommendation;
  const ctx = result?.context;
  const timing = result?.timing;
  const ingBreakdown: any[] = rec?.ingredientBreakdown || [];

  const ingCounts = useMemo(() => {
    const c: Record<string, number> = { safe: 0, caution: 0, warning: 0, avoid: 0, unknown: 0 };
    for (const item of ingBreakdown) { const v = item.verdict || 'unknown'; c[v] = (c[v] || 0) + 1; }
    return c;
  }, [ingBreakdown]);

  const statusConf: any = rec ? (STATUS_CONFIG[rec.status] || STATUS_CONFIG.use_caution) : null;
  const confidenceConf: any = rec?.confidence ? (CONFIDENCE_CONFIG[rec.confidence.label] || CONFIDENCE_CONFIG.medium) : null;
  const StatusIcon = statusConf?.Icon || AlertTriangleIcon;
  const nutFlags: any[] = rec?.nutritionFlags || [];
  const highFlags = useMemo(() => nutFlags.filter((f: any) => f.level === 'high'), [nutFlags]);
  const mediumFlags = useMemo(() => nutFlags.filter((f: any) => f.level === 'medium'), [nutFlags]);
  const evidence: any[] = rec?.scientificEvidenceReferences || [];
  const warnings: any[] = rec?.warnings || [];
  const profileFactors: any = rec?.userProfileFactorsUsed || {};
  const keyReasons: any[] = rec?.keyReasons || [];
  const ingredientReasons = useMemo(() => keyReasons.filter((r: any) => r.type === 'ingredient'), [keyReasons]);
  const nutritionReasons = useMemo(() => keyReasons.filter((r: any) => r.type === 'nutrition'), [keyReasons]);
  const userConflictReasons = useMemo(() => keyReasons.filter((r: any) => r.type === 'user_conflict'), [keyReasons]);
  const betterAlts = rec?.betterAlternatives;
  const learnMore = rec?.learnMore;
  const regulatoryInfo = rec?.regulatoryInfo;

  if (isLoading) {
    const stageChips = ['OCR', 'Translate', 'Ingredients', 'Nutrition', 'Evidence', 'Confidence'];
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <View className="flex-row items-center px-5 py-3">
          <Pressable onPress={() => router.back()} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
            <ChevronLeftIcon size={20} className="text-foreground" />
          </Pressable>
          <Text className="text-foreground text-lg font-bold ml-3">Decision Report</Text>
        </View>
        <View className="flex-1 items-center justify-center gap-4 px-10">
          <View className="w-20 h-20 rounded-full items-center justify-center" style={{ backgroundColor: 'rgba(22,163,89,0.1)' }}>
            <ActivityIndicator size="large" color="rgba(22,163,89,1)" />
          </View>
          <Text className="text-foreground text-xl font-bold tracking-tight text-center">Analyzing Your Product</Text>
          <Text className="text-muted-foreground text-sm text-center leading-relaxed">
            {['Reading the product label…', 'Cross-referencing your dietary preferences…', 'Checking ingredient safety data…', 'Evaluating nutrition facts…', 'Consulting scientific references…', 'Generating your personalized recommendation…'][Math.floor(Date.now() / 2500) % 6]}
          </Text>
          <View className="flex-row flex-wrap gap-2 justify-center mt-2">
            {stageChips.map((stage) => (
              <View key={stage} className="rounded-full px-3 py-1.5" style={{ backgroundColor: 'rgba(22,163,89,0.08)' }}>
                <Text style={{ fontSize: 10, fontWeight: '600', color: 'rgba(22,163,89,1)' }}>{stage}</Text>
              </View>
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !rec) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <View className="flex-row items-center px-5 py-3">
          <Pressable onPress={() => router.back()} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
            <ChevronLeftIcon size={20} className="text-foreground" />
          </Pressable>
        </View>
        <View className="flex-1 items-center justify-center gap-4 px-10">
          <View className="w-16 h-16 rounded-full items-center justify-center" style={{ backgroundColor: 'rgba(220,38,38,0.1)' }}>
            <AlertTriangleIcon size={28} className="text-destructive" />
          </View>
          <Text className="text-foreground text-lg font-bold">Report Unavailable</Text>
          <Text className="text-muted-foreground text-sm text-center">{error || 'No recommendation data returned.'}</Text>
          <ScanDebugErrorExtras imageBase64={capturedImage} latency={scanLatency} />
          <Pressable onPress={runPipeline} className="bg-primary rounded-xl py-3.5 px-8 mt-2 active:scale-[0.98]">
            <Text className="text-primary-foreground text-sm font-bold">Try Again</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <View className="flex-row items-center justify-between px-5 py-3">
        <Pressable onPress={() => router.back()} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
          <ChevronLeftIcon size={20} className="text-foreground" />
        </Pressable>
        <View className="items-center">
          <Text className="text-foreground text-xs font-bold uppercase tracking-wider">Decision Report</Text>
          <Text className="text-muted-foreground text-[10px]">NDIE v1.0</Text>
        </View>
        <Pressable className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
          <ShareIcon size={18} className="text-foreground" />
        </Pressable>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={runPipeline} tintColor={isDark ? '#34d399' : '#16a34a'} />}>

        <ScanDebugReportSection imageBase64={capturedImage} latency={scanLatency} />

        {/* SECTION 1: Overall Recommendation */}
        <View className="px-5 mb-5">
          <LinearGradient colors={statusConf?.gradientColors || STATUS_CONFIG.use_caution.gradientColors} style={{ borderRadius: 24, padding: 24, alignItems: 'center' }}>
            <Text className="text-muted-foreground text-[10px] uppercase tracking-widest mb-4">Overall Recommendation</Text>
            <View style={{ width: 104, height: 104, borderRadius: 52, borderWidth: 5, borderColor: statusConf?.ringColor || 'rgba(234,179,8,1)', alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: statusConf?.bgColor || 'rgba(234,179,8,1)', alignItems: 'center', justifyContent: 'center' }}>
                <StatusIcon size={32} color="#ffffff" />
              </View>
            </View>
            <Text className="text-foreground text-2xl font-bold tracking-tight mt-4 text-center">{statusConf?.label || 'Unknown'}</Text>
            <Text className="text-muted-foreground text-xs mt-1 text-center">{rec.productName || 'Product'}</Text>
            <View className="flex-row gap-5 mt-4">
              {[{ key: 'safe', label: 'Safe', color: 'rgba(22,163,89,1)' }, { key: 'caution', label: 'Caution', color: 'rgba(234,179,8,1)' }, { key: 'avoid', label: 'Avoid', color: 'rgba(220,38,38,1)' }].map(({ key, label, color }) => (
                <View key={key} className="items-center">
                  <View className="flex-row items-center gap-1">
                    <View className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                    <Text className="text-foreground text-base font-bold">{ingCounts[key] || 0}</Text>
                  </View>
                  <Text className="text-muted-foreground text-[10px]">{label}</Text>
                </View>
              ))}
            </View>
          </LinearGradient>
        </View>

        {/* SECTION 2: Confidence */}
        {rec.confidence ? (
          <View className="px-5 mb-5">
            <SectionHeader icon={<ZapIcon size={13} className="text-primary" />} title="Confidence Level" />
            <View className="bg-card rounded-2xl p-4">
              <View className="flex-row items-center justify-between mb-3">
                <View className="rounded-full px-3 py-1" style={{ backgroundColor: confidenceConf?.bgColor }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: confidenceConf?.color }}>{confidenceConf?.label}</Text>
                </View>
                <Text className="text-foreground text-2xl font-bold">{Math.round((rec.confidence.overall || 0) * 100)}%</Text>
              </View>
              <View className="h-2 rounded-full bg-muted overflow-hidden mb-3">
                <View className="h-full rounded-full" style={{ width: `${Math.round((rec.confidence.overall || 0) * 100)}%`, backgroundColor: confidenceConf?.color }} />
              </View>
              {(rec.confidence.limitingFactors || []).length > 0 && (
                <View className="gap-1.5">
                  <Text className="text-muted-foreground text-[10px] uppercase tracking-wider">Limiting Factors</Text>
                  {rec.confidence.limitingFactors.map((f: string, i: number) => (
                    <View key={i} className="flex-row items-start gap-2"><InfoIcon size={11} className="text-muted-foreground" style={{ marginTop: 2 }} /><Text className="text-muted-foreground text-xs flex-1">{f}</Text></View>
                  ))}
                </View>
              )}
            </View>
          </View>
        ) : null}

        {/* SECTION 3: Summary */}
        <View className="px-5 mb-5">
          <SectionHeader icon={<HeartIcon size={13} className="text-primary" />} title="Personalized Summary" />
          <View className="bg-card rounded-2xl p-4"><Text className="text-foreground text-sm leading-relaxed">{rec.summary}</Text></View>
        </View>

        {/* SECTION 4: Key Reasons */}
        {keyReasons.length > 0 && (
          <View className="px-5 mb-5">
            <SectionHeader icon={<InfoIcon size={13} className="text-primary" />} title="Key Reasons" />
            <View className="bg-card rounded-2xl p-4 gap-3">
              {ingredientReasons.map((r: any, i: number) => (
                <View key={`ing-${i}`} className="flex-row items-start gap-3">
                  <View className="w-6 h-6 rounded-md items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: (VERDICT_COLORS[r.verdict] || {}).bg || 'rgba(0,0,0,0.05)' }}>
                    <BeakerIcon size={12} style={{ color: (VERDICT_COLORS[r.verdict] || {}).dot || '#999' }} />
                  </View>
                  <View className="flex-1"><Text className="text-foreground text-xs font-semibold">{r.ingredient}</Text><Text className="text-muted-foreground text-xs">{r.detail}</Text></View>
                </View>
              ))}
              {nutritionReasons.map((r: any, i: number) => (
                <View key={`nut-${i}`} className="flex-row items-start gap-3">
                  <View className="w-6 h-6 rounded-md items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: r.userProfileRelevant ? 'rgba(234,179,8,0.12)' : 'rgba(59,130,246,0.1)' }}>
                    <TrendingUpIcon size={12} style={{ color: r.userProfileRelevant ? 'rgba(234,179,8,1)' : 'rgba(59,130,246,1)' }} />
                  </View>
                  <View className="flex-1"><Text className="text-foreground text-xs font-semibold">{r.nutrient}: {r.value}</Text><Text className="text-muted-foreground text-xs">{r.detail}</Text></View>
                </View>
              ))}
              {userConflictReasons.map((r: any, i: number) => (
                <View key={`uc-${i}`} className="flex-row items-start gap-3">
                  <View className="w-6 h-6 rounded-md items-center justify-center flex-shrink-0 mt-0.5" style={{ backgroundColor: 'rgba(220,38,38,0.1)' }}>
                    <AlertTriangleIcon size={12} style={{ color: 'rgba(220,38,38,1)' }} />
                  </View>
                  <View className="flex-1"><Text className="text-foreground text-xs font-semibold">{r.ingredient}</Text><Text className="text-xs" style={{ color: 'rgba(220,38,38,1)' }}>{r.detail}</Text></View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* SECTION 5: Ingredient Highlights */}
        {ingBreakdown.length > 0 && (
          <View className="px-5 mb-5">
            <SectionHeader icon={<BeakerIcon size={13} className="text-primary" />} title="Ingredient Highlights" subtitle={`${ingBreakdown.length} ingredients`} />
            {ingBreakdown.map((item: any, i: number) => (<IngredientHighlightRow key={item.id || i} item={item} />))}
          </View>
        )}

        {/* SECTION 6: Nutrition Highlights */}
        {nutFlags.length > 0 && (
          <View className="px-5 mb-5">
            <SectionHeader icon={<TrendingUpIcon size={13} className="text-primary" />} title="Nutrition Highlights" />
            <View className="bg-card rounded-2xl p-4 gap-2">
              {highFlags.map((f: any, i: number) => (
                <View key={`h-${i}`} className="flex-row items-start gap-2">
                  <View className="w-1.5 h-1.5 rounded-full mt-1.5" style={{ backgroundColor: 'rgba(220,38,38,1)' }} />
                  <View className="flex-1">
                    <Text className="text-foreground text-xs font-semibold">{f.message}</Text>
                    {f.guidance ? <Text className="text-muted-foreground text-[10px] mt-0.5">{f.guidance}</Text> : null}
                    {f.userProfileRelevant && (
                      <View className="flex-row items-center gap-1 mt-1"><HeartIcon size={10} style={{ color: 'rgba(220,38,38,1)' }} /><Text style={{ fontSize: 9, fontWeight: '600', color: 'rgba(220,38,38,1)' }}>Relevant to your profile</Text></View>
                    )}
                  </View>
                </View>
              ))}
              {mediumFlags.slice(0, 3).map((f: any, i: number) => (
                <View key={`m-${i}`} className="flex-row items-start gap-2"><View className="w-1.5 h-1.5 rounded-full mt-1.5" style={{ backgroundColor: 'rgba(234,179,8,1)' }} /><Text className="text-muted-foreground text-xs flex-1">{f.message}</Text></View>
              ))}
              {highFlags.length === 0 && mediumFlags.length === 0 && <Text className="text-muted-foreground text-xs">No significant nutrition concerns detected.</Text>}
            </View>
          </View>
        )}

        {/* SECTION 7: Scientific Evidence */}
        <View className="px-5 mb-5">
          <SectionHeader icon={<BookOpenIcon size={13} className="text-primary" />} title="Scientific Evidence" subtitle={evidence.length > 0 ? `${evidence.length} refs` : undefined} />
          {evidence.length > 0 ? (
            <View>
              <View className="flex-row gap-2 mb-3">
                {Object.entries(ctx?.scientificEvidence?.evidenceLevels || {}).map(([level, count]: [string, any]) => (
                  <View key={level} className="rounded-full px-2.5 py-1 flex-row items-center gap-1" style={{ backgroundColor: (EVIDENCE_LEVEL_COLORS[level] || 'rgba(150,150,150,1)').replace('1)', '0.1)') }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: EVIDENCE_LEVEL_COLORS[level] || 'rgba(150,150,150,1)' }} />
                    <Text style={{ fontSize: 10, fontWeight: '600', color: EVIDENCE_LEVEL_COLORS[level] || 'rgba(100,100,100,1)' }}>{level} ({count})</Text>
                  </View>
                ))}
              </View>
              {evidence.slice(0, 3).map((refItem: any, i: number) => (<EvidenceCard key={refItem.id || i} refItem={refItem} />))}
              {evidence.length > 3 && (
                <Pressable className="flex-row items-center justify-center gap-1 py-2 active:opacity-60"><Text className="text-primary text-xs font-semibold">View all {evidence.length} references</Text><ChevronDownIcon size={12} className="text-primary" /></Pressable>
              )}
            </View>
          ) : (
            <View className="bg-card rounded-2xl p-4"><Text className="text-muted-foreground text-xs">No scientific evidence references available for this product.</Text></View>
          )}
        </View>

        {/* SECTION 8: Profile Factors */}
        <View className="px-5 mb-5">
          <SectionHeader icon={<TargetIcon size={13} className="text-primary" />} title="Profile Factors Considered" />
          <View className="bg-card rounded-2xl p-4">
            {profileFactors.used ? (
              <View className="gap-3">
                <View className="flex-row items-center gap-2"><ShieldCheckIcon size={14} style={{ color: 'rgba(22,163,89,1)' }} /><Text className="text-foreground text-xs font-semibold">Personalized for your profile</Text></View>
                {(profileFactors.factors || []).map((factor: any, i: number) => (
                  <View key={i} className="flex-row items-start gap-2">
                    <View className="w-1.5 h-1.5 rounded-full mt-1.5" style={{ backgroundColor: factor.impact === 'critical' ? 'rgba(220,38,38,1)' : factor.impact === 'high' ? 'rgba(234,179,8,1)' : 'rgba(100,100,100,1)' }} />
                    <View className="flex-1"><Text className="text-foreground text-xs font-semibold capitalize">{(factor.type || '').replace('_', ' ')}</Text><Text className="text-muted-foreground text-[10px]">{(factor.values || []).join(', ')}</Text></View>
                  </View>
                ))}
                {profileFactors.country && <View className="flex-row items-center gap-2"><GlobeIcon size={12} className="text-muted-foreground" /><Text className="text-muted-foreground text-xs">Country: {profileFactors.country}</Text></View>}
              </View>
            ) : (
              <View className="gap-2">
                <Text className="text-muted-foreground text-xs">{profileFactors.message || 'No personalized profile used.'}</Text>
                <Pressable onPress={() => router.push('/')} className="flex-row items-center gap-1.5 active:opacity-60"><TargetIcon size={12} className="text-primary" /><Text className="text-primary text-xs font-semibold">Set up your food profile</Text></Pressable>
              </View>
            )}
          </View>
        </View>

        {/* SECTION 9: Warnings */}
        {warnings.length > 0 && (
          <View className="px-5 mb-5">
            <SectionHeader icon={<AlertTriangleIcon size={13} className="text-destructive" />} title={`Warnings (${warnings.length})`} />
            <View className="bg-card rounded-2xl overflow-hidden">
              {warnings.map((w: any, i: number) => (
                <View key={i} className="flex-row items-start gap-3 p-4" style={{ borderBottomWidth: i < warnings.length - 1 ? 1 : 0, borderBottomColor: 'rgba(0,0,0,0.05)' }}>
                  <View className="w-7 h-7 rounded-lg items-center justify-center flex-shrink-0" style={{ backgroundColor: w.severity === 'critical' ? 'rgba(220,38,38,0.1)' : 'rgba(234,179,8,0.1)' }}>
                    <AlertTriangleIcon size={14} style={{ color: w.severity === 'critical' ? 'rgba(220,38,38,1)' : 'rgba(234,179,8,1)' }} />
                  </View>
                  <View className="flex-1"><Text className="text-foreground text-xs font-semibold">{w.ingredient || w.nutrient || 'Warning'}</Text><Text className="text-muted-foreground text-xs mt-0.5">{w.message}</Text></View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* SECTION 10: Better Alternatives — dynamic from pipeline */}
        {betterAlts?.available ? (
          <View className="px-5 mb-5">
            <SectionHeader icon={<LightbulbIcon size={13} className="text-primary" />} title="Better Alternatives" subtitle={`${(betterAlts.suggestions || []).length} options`} />
            {(betterAlts.suggestions || []).map((alt: any, i: number) => (<BetterAlternativeCard key={i} alt={alt} />))}
          </View>
        ) : null}

        {/* SECTION 11: Learn More — dynamic from pipeline */}
        {learnMore?.available ? (
          <View className="px-5 mb-5">
            <SectionHeader icon={<BookOpenIcon size={13} className="text-primary" />} title="Learn More" />
            {(learnMore.cards || []).map((card: any, i: number) => (<LearnMoreCard key={i} card={card} />))}
          </View>
        ) : null}

        {/* SECTION 12: Regulatory Information — dynamic from pipeline */}
        {regulatoryInfo?.available ? (
          <View className="px-5 mb-5">
            <SectionHeader icon={<GlobeIcon size={13} className="text-primary" />} title="Regulatory Information" />
            <View className="bg-card rounded-2xl p-4 gap-1">
              <Text className="text-muted-foreground text-xs mb-2">{regulatoryInfo.summary}</Text>
              {(regulatoryInfo.items || []).map((item: any, i: number) => (
                <RegulatoryItemRow key={i} item={item} isLast={i === (regulatoryInfo.items || []).length - 1} />
              ))}
            </View>
          </View>
        ) : null}

        {/* Footer: Pipeline metadata */}
        <View className="px-5 mb-5">
          <View className="bg-card rounded-2xl p-4 gap-2">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5"><ClockIcon size={11} className="text-muted-foreground" /><Text className="text-muted-foreground text-[10px]">Generated {new Date(rec.generatedAt).toLocaleTimeString()}</Text></View>
              <View className="flex-row items-center gap-1.5"><ZapIcon size={11} className="text-muted-foreground" /><Text className="text-muted-foreground text-[10px]">Pipeline: {Object.values(timing || {}).reduce((sum: number, t: any) => sum + (Number(t) || 0), 0)}ms</Text></View>
            </View>
            {ctx?.confidence?.stages ? (
              <View className="flex-row flex-wrap gap-1">
                {Object.entries(ctx.confidence.stages).map(([stage, conf]: [string, any]) => (
                  <View key={stage} className="rounded-full px-2 py-0.5" style={{ backgroundColor: conf >= 0.8 ? 'rgba(22,163,89,0.1)' : conf >= 0.5 ? 'rgba(234,179,8,0.1)' : 'rgba(220,38,38,0.08)' }}>
                    <Text style={{ fontSize: 8, fontWeight: '600', color: conf >= 0.8 ? 'rgba(22,163,89,1)' : conf >= 0.5 ? 'rgba(202,138,4,1)' : 'rgba(220,38,38,0.8)' }}>{stage}: {Math.round(conf * 100)}%</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>

        {/* Rate This Recommendation — exactly ONE instance */}
        <View className="px-5 mb-3">
          <View className="bg-card rounded-2xl p-4 flex-row items-center gap-4">
            <ThumbsUpIcon size={20} className="text-primary" />
            <View className="flex-1">
              <Text className="text-foreground text-sm font-bold">Was this helpful?</Text>
              <Text className="text-muted-foreground text-xs mt-0.5">Rate this recommendation to improve future results.</Text>
            </View>
            <Pressable onPress={() => router.push('/feedback')} className="bg-primary/10 rounded-lg px-4 py-2 active:scale-[0.97]">
              <Text className="text-primary text-xs font-bold">Rate</Text>
            </Pressable>
          </View>
        </View>

        {/* Report Issue Link — exactly ONE instance */}
        <View className="px-5 mb-3">
          <Pressable onPress={() => router.push('/feedback')} className="flex-row items-center justify-center gap-1.5 py-2 active:opacity-60">
            <BugIcon size={12} className="text-muted-foreground" />
            <Text className="text-muted-foreground text-xs">Report an issue with this report</Text>
          </Pressable>
        </View>

      </ScrollView>

      {/* Bottom Actions */}
      <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background flex-row gap-3">
        <Pressable onPress={() => router.push('/scanner')} className="flex-1 bg-primary rounded-xl py-4 items-center active:scale-[0.98]">
          <Text className="text-primary-foreground text-base font-bold">Scan Another</Text>
        </Pressable>
        <Pressable className="w-12 h-12 rounded-xl bg-card items-center justify-center active:scale-[0.95]">
          <BookmarkIcon size={20} className="text-foreground" />
        </Pressable>
        <Pressable className="w-12 h-12 rounded-xl bg-card items-center justify-center active:scale-[0.95]">
          <DownloadIcon size={20} className="text-foreground" />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
