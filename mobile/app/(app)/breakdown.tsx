import { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Image,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeftIcon,
  CheckIcon,
  AlertTriangleIcon,
  XCircleIcon,
  ChevronDownIcon,
  ShieldCheckIcon,
  CrownIcon,
  BeakerIcon,
  FileTextIcon,
  ShareIcon,
  ZapIcon,
  InfoIcon,
  LightbulbIcon,
  HeartIcon,
  TrendingUpIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { useApp, useAuth, useTheme } from '@/src/hooks';
import {
  DEFAULT_LANGUAGE,
  getPrimaryLanguage,
  isChineseLanguage,
  languageNativeLabel,
  localizedScanName,
} from '@/src/lib/languages';

cssInterop(ChevronLeftIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(AlertTriangleIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(XCircleIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ChevronDownIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ShieldCheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CrownIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(BeakerIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(FileTextIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ShareIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ZapIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(InfoIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LightbulbIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(HeartIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(TrendingUpIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

const DECISION_CONFIG: Record<string, {
  ringColor: string;
  bgColor: string;
  bgLight: string;
  label: string;
  Icon: any;
  gradientColors: [string, string];
}> = {
  green: {
    ringColor: 'rgba(22,163,89,1)',
    bgColor: 'rgba(22,163,89,1)',
    bgLight: 'rgba(22,163,89,0.08)',
    label: 'Recommended for You',
    Icon: CheckIcon,
    gradientColors: ['rgba(22,163,89,0.12)', 'rgba(22,163,89,0.02)'],
  },
  yellow: {
    ringColor: 'rgba(234,179,8,1)',
    bgColor: 'rgba(234,179,8,1)',
    bgLight: 'rgba(234,179,8,0.08)',
    label: 'Consider Alternatives',
    Icon: AlertTriangleIcon,
    gradientColors: ['rgba(234,179,8,0.12)', 'rgba(234,179,8,0.02)'],
  },
  red: {
    ringColor: 'rgba(220,38,38,1)',
    bgColor: 'rgba(220,38,38,1)',
    bgLight: 'rgba(220,38,38,0.08)',
    label: 'Not Recommended',
    Icon: XCircleIcon,
    gradientColors: ['rgba(220,38,38,0.12)', 'rgba(220,38,38,0.02)'],
  },
};

function ReasonRow({ reason }: { reason: any }) {
  const isPositive = reason.type === 'positive';
  const isWarning = reason.type === 'warning';
  const isConcern = reason.type === 'concern';

  const iconBg = isPositive
    ? 'rgba(22,163,89,0.12)'
    : isWarning
      ? 'rgba(234,179,8,0.12)'
      : 'rgba(59,130,246,0.12)';

  const iconColor = isPositive
    ? 'rgba(22,163,89,1)'
    : isWarning
      ? 'rgba(202,138,4,1)'
      : 'rgba(59,130,246,1)';

  const iconEl = isPositive ? (
    <CheckIcon size={15} color={iconColor} />
  ) : isWarning ? (
    <AlertTriangleIcon size={15} color={iconColor} />
  ) : (
    <InfoIcon size={15} color={iconColor} />
  );

  const prefix = isPositive ? '✓' : isWarning ? '⚠' : '•';

  return (
    <View className="flex-row items-start gap-3" style={{ marginBottom: 12 }}>
      <View
        className="w-7 h-7 rounded-lg items-center justify-center flex-shrink-0 mt-0.5"
        style={{ backgroundColor: iconBg }}
      >
        {iconEl}
      </View>
      <View className="flex-1">
        <Text className="text-foreground text-sm leading-snug" style={{ fontWeight: '500' }}>
          {reason.text_en}
        </Text>
        <Text className="text-muted-foreground text-xs mt-0.5 leading-snug">
          {reason.text_zh}
        </Text>
      </View>
    </View>
  );
}

function IngredientRow({ item, preferChinese }: { item: any; preferChinese: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const isGreen = item.verdict === 'green';
  const isRed = item.verdict === 'red';
  const verdictColor = isGreen ? 'rgba(22,163,89,1)' : isRed ? 'rgba(220,38,38,1)' : 'rgba(234,179,8,1)';
  const verdictBg = isGreen ? 'rgba(22,163,89,0.1)' : isRed ? 'rgba(220,38,38,0.1)' : 'rgba(234,179,8,0.1)';

  return (
    <Pressable
      onPress={() => item.is_additive && setExpanded(!expanded)}
      className="bg-card rounded-xl overflow-hidden active:scale-[0.99]"
      style={{ marginBottom: 8 }}
    >
      <View className="flex-row items-stretch">
        <View style={{ width: 3, backgroundColor: verdictColor }} />
        <View className="flex-1 p-3.5">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2 flex-1 min-w-0">
              <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: verdictBg }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: verdictColor }}>
                  {item.category}
                </Text>
              </View>
              {item.is_additive && (
                <View className="flex-row items-center gap-1">
                  <BeakerIcon size={9} color={verdictColor} />
                  <Text style={{ fontSize: 9, fontWeight: '600', color: verdictColor }}>
                    E-NUMBER
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View className="flex-row items-start gap-2">
            <View className="flex-1">
              <Text className="text-foreground text-sm font-semibold">
                {preferChinese
                  ? (item.translated_zh || item.translated_en || item.original_text)
                  : (item.translated_en || item.original_text)}
              </Text>
              <Text className="text-muted-foreground text-xs mt-0.5">
                {preferChinese
                  ? (item.translated_en || item.original_text)
                  : (item.translated_zh || item.original_text)}
              </Text>
            </View>
            <Text className="text-muted-foreground text-xs" style={{ marginTop: 2 }}>
              {item.original_text}
            </Text>
          </View>

          {item.is_additive && (
            <View
              className="flex-row items-center gap-2 mt-3 pt-3"
              style={{ borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)' }}
            >
              <ChevronDownIcon
                size={13}
                className="text-muted-foreground"
                style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
              />
              <Text className="text-muted-foreground text-xs">
                {expanded ? 'Tap to collapse' : 'View scientific explanation'}
              </Text>
            </View>
          )}

          {expanded && item.is_additive && (
            <View className="mt-3 gap-3">
              <View className="gap-2">
                <Text className="text-foreground text-xs leading-relaxed">
                  {item.explanation_en}
                </Text>
                <Text className="text-muted-foreground text-xs leading-relaxed">
                  {item.explanation_zh}
                </Text>
              </View>
              {item.health_standard && (
                <View className="rounded-lg px-3 py-2 flex-row items-center gap-2" style={{ backgroundColor: 'rgba(0,0,0,0.03)' }}>
                  <ShieldCheckIcon size={12} color="rgba(22,163,89,1)" />
                  <Text className="text-muted-foreground text-[10px] font-medium flex-1">
                    {item.health_standard}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

function AlternativeCard({ alt, locked }: { alt: any; locked?: boolean }) {
  return (
    <View
      className="rounded-2xl overflow-hidden"
      style={{
        width: 190,
        backgroundColor: locked ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,1)',
        borderWidth: locked ? 1 : 0,
        borderColor: locked ? 'rgba(0,0,0,0.06)' : 'transparent',
      }}
    >
      <View style={{ position: 'relative' }}>
        <Image
          source={{ uri: alt.image_url }}
          style={{ width: '100%', height: 110 }}
          resizeMode="cover"
        />
        {locked && (
          <View style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.35)',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <View className="items-center gap-2">
              <CrownIcon size={20} className="text-white" />
              <Text className="text-white text-xs font-bold">Premium</Text>
            </View>
          </View>
        )}
      </View>
      <View className="p-3 gap-1.5">
        <Text numberOfLines={1} className="text-foreground text-sm font-semibold">
          {alt.name}
        </Text>
        <Text className="text-muted-foreground text-xs">{alt.brand}</Text>
        {!locked && (
          <View className="flex-row items-start gap-1.5 mt-1">
            <LightbulbIcon size={11} className="text-primary" style={{ marginTop: 1 }} />
            <Text className="text-primary text-[10px] font-semibold flex-1 leading-snug">
              {alt.why_en}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function BreakdownScreen() {
  const { client } = useApp();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const params = useLocalSearchParams();
  const scanId = (params.scan_id as string) || 'scan-1';
  const queryClient = useQueryClient();

  const { data: scan, isFetching } = useQuery({
    queryKey: ['scan', scanId],
    queryFn: async () => {
      const { data, error } = await client
        .from('scans')
        .select('*')
        .eq('id', scanId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: userProfile } = useQuery({
    queryKey: ['food-profile', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await client
        .from('food_profiles')
        .select('preferred_languages_json')
        .eq('user_id', user.id);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!user?.id,
  });

  const { data: ingredients } = useQuery({
    queryKey: ['ingredients', scanId],
    queryFn: async () => {
      const { data, error } = await client
        .from('ingredients')
        .select('*')
        .eq('scan_id', scanId)
        .order('createdAt', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  if (!scan) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground">Loading decision report…</Text>
      </SafeAreaView>
    );
  }

  const preferredLang = getPrimaryLanguage(
    userProfile?.preferred_languages_json,
    DEFAULT_LANGUAGE
  );
  const preferChinese = isChineseLanguage(preferredLang);
  const dc = DECISION_CONFIG[scan.decision] || DECISION_CONFIG.yellow;
  const DecisionIcon = dc.Icon;

  const reasons = Array.isArray(scan.reasons_json)
    ? scan.reasons_json
    : typeof scan.reasons_json === 'string'
      ? JSON.parse(scan.reasons_json)
      : [];

  const nutrition = typeof scan.nutrition_json === 'string'
    ? JSON.parse(scan.nutrition_json)
    : scan.nutrition_json || {};

  const alternatives = Array.isArray(scan.alternatives_json)
    ? scan.alternatives_json
    : typeof scan.alternatives_json === 'string'
      ? JSON.parse(scan.alternatives_json)
      : [];

  const positiveCount = reasons.filter((r: any) => r.type === 'positive').length;
  const warningCount = reasons.filter((r: any) => r.type === 'warning').length;
  const concernCount = reasons.filter((r: any) => r.type === 'concern').length;

  const nutritionRows = [
    { label: 'Calories', value: nutrition.calories, unit: 'kcal' },
    { label: 'Protein', value: nutrition.protein },
    { label: 'Carbs', value: nutrition.carbs },
    { label: 'Fat', value: nutrition.fat },
    { label: 'Sugar', value: nutrition.sugar, highlight: true },
    { label: 'Sodium', value: nutrition.sodium, highlight: true },
    { label: 'Fiber', value: nutrition.fiber },
  ];

  const greenCount = ingredients?.filter((i: any) => i.verdict === 'green').length ?? 0;
  const yellowCount = ingredients?.filter((i: any) => i.verdict === 'yellow').length ?? 0;
  const redCount = ingredients?.filter((i: any) => i.verdict === 'red').length ?? 0;

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3">
        <Pressable
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]"
        >
          <ChevronLeftIcon size={20} className="text-foreground" />
        </Pressable>
        <View className="items-center">
          <Text className="text-foreground text-xs font-bold uppercase tracking-wider">
            Decision Report
          </Text>
          <Text className="text-muted-foreground text-[10px]">
            {scan.origin_language || 'label'} → {languageNativeLabel(preferredLang)}
          </Text>
        </View>
        <Pressable className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
          <ShareIcon size={18} className="text-foreground" />
        </Pressable>
      </View>

      <FlatList
        data={ingredients}
        keyExtractor={(item: any) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={() => {
              queryClient.invalidateQueries({ queryKey: ['scan', scanId] });
              queryClient.invalidateQueries({ queryKey: ['ingredients', scanId] });
            }}
            tintColor={isDark ? '#34d399' : '#16a34a'}
          />
        }
        ListHeaderComponent={
          <View className="gap-5">
            {/* ── Product Header ── */}
            <View className="px-5 flex-row items-center gap-3">
              <Image
                source={{ uri: scan.image_url }}
                style={{ width: 56, height: 56, borderRadius: 16 }}
                resizeMode="cover"
              />
              <View className="flex-1">
                <Text className="text-muted-foreground text-[10px] uppercase tracking-wider">
                  {scan.brand}
                </Text>
                <Text className="text-foreground text-lg font-bold tracking-tight">
                  {localizedScanName(scan, preferredLang)}
                </Text>
                <Text className="text-muted-foreground text-xs">
                  {preferChinese
                    ? (scan.product_name_en || scan.product_name)
                    : (scan.product_name_zh || scan.product_name)}
                </Text>
              </View>
            </View>

            {/* ── YOUR DECISION ── */}
            <View className="px-5">
              <LinearGradient
                colors={dc.gradientColors}
                style={{ borderRadius: 24, padding: 24, alignItems: 'center' }}
              >
                <Text className="text-muted-foreground text-[10px] uppercase tracking-widest mb-4">
                  Your Decision
                </Text>

                <View
                  style={{
                    width: 112,
                    height: 112,
                    borderRadius: 56,
                    borderWidth: 5,
                    borderColor: dc.ringColor,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 86,
                      height: 86,
                      borderRadius: 43,
                      backgroundColor: dc.bgColor,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <DecisionIcon size={34} color="#ffffff" />
                  </View>
                </View>

                <Text className="text-foreground text-2xl font-bold tracking-tight mt-4 text-center">
                  {dc.label}
                </Text>
                <Text className="text-muted-foreground text-xs mt-1 text-center">
                  {preferChinese
                    ? (scan.decision_label_zh || scan.decision_label_en)
                    : scan.decision_label_en}
                </Text>

                <View className="flex-row gap-6 mt-5">
                  <View className="items-center">
                    <View className="flex-row items-center gap-1">
                      <View className="w-2 h-2 rounded-full" style={{ backgroundColor: 'rgba(22,163,89,1)' }} />
                      <Text className="text-foreground text-base font-bold">{positiveCount}</Text>
                    </View>
                    <Text className="text-muted-foreground text-[10px]">Good</Text>
                  </View>
                  <View className="items-center">
                    <View className="flex-row items-center gap-1">
                      <View className="w-2 h-2 rounded-full" style={{ backgroundColor: 'rgba(234,179,8,1)' }} />
                      <Text className="text-foreground text-base font-bold">{warningCount}</Text>
                    </View>
                    <Text className="text-muted-foreground text-[10px]">Warnings</Text>
                  </View>
                  <View className="items-center">
                    <View className="flex-row items-center gap-1">
                      <View className="w-2 h-2 rounded-full" style={{ backgroundColor: 'rgba(59,130,246,1)' }} />
                      <Text className="text-foreground text-base font-bold">{concernCount}</Text>
                    </View>
                    <Text className="text-muted-foreground text-[10px]">Info</Text>
                  </View>
                </View>
              </LinearGradient>
            </View>

            {/* ── WHY? ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <InfoIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">Why?</Text>
              </View>

              <View className="bg-card rounded-2xl p-4">
                {reasons.map((reason: any, idx: number) => (
                  <ReasonRow key={idx} reason={reason} />
                ))}
              </View>
            </View>

            {/* ── Nutrition Summary ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <TrendingUpIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">
                  Nutrition Summary
                </Text>
                <Text className="text-muted-foreground text-[10px]">
                  per {nutrition.serving_size || '100g'}
                </Text>
              </View>

              <View className="bg-card rounded-2xl p-4">
                <View className="flex-row flex-wrap" style={{ gap: 0 }}>
                  {nutritionRows.map((row, idx) => (
                    <View
                      key={idx}
                      style={{
                        width: '33.33%',
                        paddingVertical: 10,
                        paddingHorizontal: 4,
                        borderBottomWidth: idx < nutritionRows.length - 3 ? 1 : 0,
                        borderBottomColor: 'rgba(0,0,0,0.05)',
                      }}
                      className="items-center"
                    >
                      <Text
                        className="text-foreground text-lg font-bold"
                        style={{ color: row.highlight ? dc.ringColor : undefined }}
                      >
                        {row.value}
                      </Text>
                      <Text className="text-muted-foreground text-[10px] mt-0.5">
                        {row.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            {/* ── Ingredient Intelligence ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <BeakerIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">
                  Ingredient Intelligence
                </Text>
                <View className="flex-row items-center gap-2 ml-auto">
                  <View className="flex-row items-center gap-1">
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'rgba(22,163,89,1)' }} />
                    <Text className="text-muted-foreground text-[9px]">{greenCount}</Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'rgba(234,179,8,1)' }} />
                    <Text className="text-muted-foreground text-[9px]">{yellowCount}</Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'rgba(220,38,38,1)' }} />
                    <Text className="text-muted-foreground text-[9px]">{redCount}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        }
        renderItem={({ item }: any) => (
          <View className="px-5">
            <IngredientRow item={item} preferChinese={preferChinese} />
          </View>
        )}
        ListFooterComponent={
          <View className="gap-5 mt-2">
            {/* ── Scientific Explanation ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <FileTextIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">
                  Scientific Explanation
                </Text>
              </View>

              <View className="bg-card rounded-2xl p-4 gap-2">
                <Text className="text-foreground text-sm leading-relaxed">
                  {scan.scientific_explanation_en}
                </Text>
                <View style={{ height: 1, backgroundColor: 'rgba(0,0,0,0.05)' }} />
                <Text className="text-muted-foreground text-xs leading-relaxed">
                  {scan.scientific_explanation_zh}
                </Text>
              </View>
            </View>

            {/* ── Potential Concerns ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <AlertTriangleIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">
                  Potential Concerns
                </Text>
              </View>

              <View className="bg-card rounded-2xl p-4 gap-2">
                <Text className="text-foreground text-sm leading-relaxed">
                  {scan.concerns_en}
                </Text>
                <View style={{ height: 1, backgroundColor: 'rgba(0,0,0,0.05)' }} />
                <Text className="text-muted-foreground text-xs leading-relaxed">
                  {scan.concerns_zh}
                </Text>
              </View>
            </View>

            {/* ── Suggested Better Alternatives ── */}
            <View className="px-5 gap-3">
              <View className="flex-row items-center gap-2">
                <View className="w-6 h-6 rounded-md bg-primary/10 items-center justify-center">
                  <LightbulbIcon size={13} className="text-primary" />
                </View>
                <Text className="text-foreground text-sm font-bold tracking-tight">
                  Better Alternatives
                </Text>
                <View className="flex-row items-center gap-1 bg-primary/10 rounded-full px-2 py-0.5 ml-auto">
                  <CrownIcon size={10} className="text-primary" />
                  <Text className="text-primary text-[9px] font-bold">PREMIUM</Text>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingRight: 20 }}
              >
                {alternatives.slice(0, 2).map((alt: any, idx: number) => (
                  <AlternativeCard key={idx} alt={alt} />
                ))}
                {alternatives.length > 2 && (
                  <AlternativeCard alt={alternatives[2]} locked />
                )}
              </ScrollView>

              {/* Premium CTA */}
              <Pressable
                onPress={() => router.push('/paywall')}
                className="flex-row items-center gap-3 rounded-2xl p-4 active:scale-[0.98]"
                style={{
                  backgroundColor: dc.bgLight,
                  borderWidth: 1,
                  borderColor: dc.ringColor.replace('1)', '0.2)'),
                }}
              >
                <View className="w-10 h-10 rounded-xl bg-primary items-center justify-center">
                  <CrownIcon size={18} className="text-primary-foreground" />
                </View>
                <View className="flex-1">
                  <Text className="text-foreground text-sm font-bold">
                    Unlock all alternatives & advanced analysis
                  </Text>
                  <Text className="text-muted-foreground text-xs">
                    Personalised matching based on your dietary profile
                  </Text>
                </View>
                <ChevronLeftIcon size={18} className="text-primary" style={{ transform: [{ rotate: '180deg' }] }} />
              </Pressable>
            </View>
          </View>
        }
      />

      {/* Bottom scan again */}
      <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
        <Pressable
          onPress={() => router.push('/scanner')}
          className="bg-primary rounded-xl py-4 items-center active:scale-[0.98]"
        >
          <Text className="text-primary-foreground text-base font-bold">
            Scan Another Product
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
