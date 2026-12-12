import { useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ChevronLeftIcon,
  CrownIcon,
  ZapIcon,
  BeakerIcon,
  LanguagesIcon,
  InfinityIcon,
  ScanLineIcon,
  CheckIcon,
  SparklesIcon,
  HeartIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';

cssInterop(ChevronLeftIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CrownIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ZapIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(BeakerIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LanguagesIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(InfinityIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ScanLineIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(SparklesIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(HeartIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

const PLANS = [
  { id: 'monthly', label: 'Monthly', price: '$8.99', period: '/month', save: null, popular: false },
  { id: 'yearly', label: 'Yearly', price: '$59.99', period: '/year', save: 'Save 44%', popular: true },
  { id: 'lifetime', label: 'Lifetime', price: '$149.99', period: 'one-time', save: 'Best value', popular: false },
];

const FEATURES = [
  {
    icon: 'zap',
    title: 'Unlimited Instant Translations',
    description: 'Scan unlimited foreign-language products with zero daily caps',
  },
  {
    icon: 'beaker',
    title: 'Advanced Bio-Chemical Analysis',
    description: 'Deep-dive into additive toxicity, long-term health impact & safe thresholds',
  },
  {
    icon: 'languages',
    title: 'All 5 Asian Languages',
    description: 'Full support for JP, KR, ZH-TW, ZH-CN & EN translation pairs',
  },
  {
    icon: 'infinity',
    title: 'Unlimited Scan History',
    description: 'Never lose a scan — full searchable history across all devices',
  },
];

function FeatureIcon({ name }: { name: string }) {
  const props = { size: 18, className: 'text-primary' };
  switch (name) {
    case 'zap':
      return <ZapIcon {...props} />;
    case 'beaker':
      return <BeakerIcon {...props} />;
    case 'languages':
      return <LanguagesIcon {...props} />;
    default:
      return <InfinityIcon {...props} />;
  }
}

export default function PaywallScreen() {
  const [selectedPlan, setSelectedPlan] = useState('yearly');

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3 absolute top-0 left-0 right-0 z-10">
        <Pressable
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full items-center justify-center active:scale-[0.97]"
          style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}
        >
          <ChevronLeftIcon size={20} className="text-white" />
        </Pressable>
        <Text className="text-white text-sm font-semibold">NutriLens Premium</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        {/* ── Hero ── */}
        <LinearGradient
          colors={['rgba(22,163,89,0.9)', 'rgba(16,120,70,0.7)', 'rgba(10,12,10,0)']}
          style={{ paddingTop: 70, paddingBottom: 30, paddingHorizontal: 24 }}
        >
          <View className="items-center gap-4">
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 20,
                backgroundColor: 'rgba(255,255,255,0.2)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CrownIcon size={36} className="text-white" />
            </View>

            <View className="items-center gap-2">
              <View className="flex-row items-center gap-1.5 rounded-full px-3 py-1" style={{ backgroundColor: 'rgba(255,255,255,0.15)' }}>
                <SparklesIcon size={11} color="#ffffff" />
                <Text className="text-white text-[10px] font-bold uppercase tracking-wider">
                  NutriLens Premium
                </Text>
              </View>
              <Text className="text-white text-3xl font-bold tracking-tight text-center">
                Decode anything.
              </Text>
              <Text className="text-white text-3xl font-bold tracking-tight text-center">
                Eat with confidence.
              </Text>
              <Text className="text-white/80 text-sm text-center mt-1 max-w-xs">
                Unlimited instant foreign-language translations & advanced
                bio-chemical analysis for every scan.
              </Text>
            </View>
          </View>
        </LinearGradient>

        {/* ── Features ── */}
        <View className="px-5 pt-6 gap-4">
          {FEATURES.map((feature) => (
            <View key={feature.icon} className="flex-row items-start gap-4">
              <View className="w-11 h-11 rounded-2xl bg-primary/10 items-center justify-center">
                <FeatureIcon name={feature.icon} />
              </View>
              <View className="flex-1">
                <Text className="text-foreground text-sm font-bold">
                  {feature.title}
                </Text>
                <Text className="text-muted-foreground text-xs mt-0.5 leading-relaxed">
                  {feature.description}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* ── Plan Selector ── */}
        <View className="px-5 pt-8 gap-3">
          <Text className="text-foreground text-base font-bold mb-1">
            Choose your plan
          </Text>

          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => setSelectedPlan(plan.id)}
                className="flex-row items-center gap-3 rounded-2xl p-4 active:scale-[0.98]"
                style={{
                  borderWidth: 2,
                  borderColor: isSelected ? 'rgba(22,163,89,1)' : 'rgba(0,0,0,0.08)',
                  backgroundColor: isSelected ? 'rgba(22,163,89,0.05)' : 'rgba(0,0,0,0.02)',
                }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 2,
                    borderColor: isSelected ? 'rgba(22,163,89,1)' : 'rgba(0,0,0,0.2)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSelected ? 'rgba(22,163,89,1)' : 'transparent',
                  }}
                >
                  {isSelected && <CheckIcon size={12} className="text-primary-foreground" />}
                </View>

                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground text-sm font-bold">{plan.label}</Text>
                    {plan.popular && (
                      <View className="bg-primary rounded-full px-2 py-0.5">
                        <Text className="text-primary-foreground text-[9px] font-bold uppercase tracking-wider">
                          Popular
                        </Text>
                      </View>
                    )}
                    {plan.save && !plan.popular && (
                      <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'rgba(234,179,8,0.15)' }}>
                        <Text style={{ fontSize: 9, fontWeight: '700', color: 'rgba(202,138,4,1)' }}>
                          {plan.save}
                        </Text>
                      </View>
                    )}
                  </View>
                  {plan.popular && (
                    <Text style={{ fontSize: 10, color: 'rgba(22,163,89,1)', fontWeight: '600' }}>
                      {plan.save}
                    </Text>
                  )}
                </View>

                <View className="items-end">
                  <Text className="text-foreground text-base font-bold">
                    {plan.price}
                  </Text>
                  <Text className="text-muted-foreground text-[10px]">
                    {plan.period}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* ── Trust badges ── */}
        <View className="px-5 pt-6 flex-row items-center justify-center gap-6">
          <View className="items-center gap-1">
            <HeartIcon size={16} className="text-primary" />
            <Text className="text-muted-foreground text-[10px]">7-day trial</Text>
          </View>
          <View className="items-center gap-1">
            <CheckIcon size={16} className="text-primary" />
            <Text className="text-muted-foreground text-[10px]">Cancel anytime</Text>
          </View>
          <View className="items-center gap-1">
            <ScanLineIcon size={16} className="text-primary" />
            <Text className="text-muted-foreground text-[10px]">No ads</Text>
          </View>
        </View>
      </ScrollView>

      {/* ── Bottom CTA ── */}
      <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
        <Pressable
          className="rounded-2xl py-4 items-center active:scale-[0.98]"
          style={{
            backgroundColor: 'rgba(22,163,89,1)',
          }}
        >
          <Text className="text-white text-base font-bold">
            Start 7-Day Free Trial
          </Text>
        </Pressable>
        <Pressable onPress={() => router.back()} className="mt-3 py-2 items-center">
          <Text className="text-muted-foreground text-sm">
            Maybe later
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
