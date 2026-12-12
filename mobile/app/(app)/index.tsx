import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ScanLineIcon,
  LanguagesIcon,
  ChevronRightIcon,
  CheckIcon,
  ChevronDownIcon,
  HeartIcon,
  ActivityIcon,
  AlertTriangleIcon,
  LeafIcon,
  ShieldCheckIcon,
  BananaIcon,
  TargetIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { useApp, useAuth, useTheme } from '@/src/hooks';
import {
  PROFILE_SECTIONS,
  STRICTNESS_OPTIONS,
  TOTAL_SECTIONS,
  OTHER_OPTION_ID,
  getSectionSelectedCount,
  type ProfileSectionId,
} from '@/src/lib/profile-options';
import {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  buildPreferredLanguages,
} from '@/src/lib/languages';

cssInterop(ScanLineIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LanguagesIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ChevronRightIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ChevronDownIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(HeartIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ActivityIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(AlertTriangleIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LeafIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ShieldCheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(BananaIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(TargetIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

const LANGUAGES = SUPPORTED_LANGUAGES;

function SectionIcon({ name, selected }: { name: string; selected: boolean }) {
  const props = { size: 20, className: selected ? 'text-primary' : 'text-muted-foreground' } as const;
  switch (name) {
    case 'heart': return <HeartIcon {...props} />;
    case 'activity': return <ActivityIcon {...props} />;
    case 'alert': return <AlertTriangleIcon {...props} />;
    case 'leaf': return <LeafIcon {...props} />;
    case 'shield': return <ShieldCheckIcon {...props} />;
    case 'banana': return <BananaIcon {...props} />;
    case 'languages': return <LanguagesIcon {...props} />;
    default: return <TargetIcon {...props} />;
  }
}

function SectionCard({
  section,
  selectedIds,
  setSelectedIds,
  isExpanded,
  onToggleExpand,
  isDark,
  otherInputs,
  setOtherInputs,
  customOptions,
  setCustomOptions,
}: {
  section: typeof PROFILE_SECTIONS[number];
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  isDark: boolean;
  otherInputs: Record<string, string>;
  setOtherInputs: (updater: (prev: Record<string, string>) => Record<string, string>) => void;
  customOptions: Record<string, { id: string; label: string }[]>;
  setCustomOptions: (updater: (prev: Record<string, { id: string; label: string }[]>) => Record<string, { id: string; label: string }[]>) => void;
}) {
  const count = getSectionSelectedCount(section.id, { [section.id]: selectedIds });
  const isOtherSelected = selectedIds.includes(OTHER_OPTION_ID);
  const otherText = otherInputs[section.id] || '';

  // ── Dark-mode aware color helpers ──
  const dimBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
  const chipUnselectedBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const chipUnselectedText = isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.7)';
  const skipTextColor = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
  const skipBorderColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
  const strictBgUnselected = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)';
  const strictRadioBorder = isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)';
  const customChipBg = isDark ? 'rgba(52,211,153,0.15)' : 'rgba(22,163,89,0.1)';
  const customChipText = isDark ? 'rgba(52,211,153,1)' : 'rgba(22,163,89,1)';
  const inputBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const inputTextColor = isDark ? '#FFFFFF' : '#000000';
  const inputPlaceholder = isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';

  const toggleOption = (optionId: string) => {
    if (section.skipId && optionId === section.skipId) {
      setSelectedIds([section.skipId]);
      return;
    }
    if (optionId === OTHER_OPTION_ID) {
      const newIds = selectedIds.includes(OTHER_OPTION_ID)
        ? selectedIds.filter((id) => id !== OTHER_OPTION_ID)
        : [...selectedIds, OTHER_OPTION_ID];
      setSelectedIds(newIds);
      return;
    }
    if (section.allowMultiple) {
      const currentWithoutSkip = selectedIds.filter(
        (id) => section.skipId === undefined || id !== section.skipId
      );
      const newIds = currentWithoutSkip.includes(optionId)
        ? currentWithoutSkip.filter((id) => id !== optionId)
        : [...currentWithoutSkip, optionId];
      setSelectedIds(newIds);
    } else {
      setSelectedIds(selectedIds.includes(optionId) ? [] : [optionId]);
    }
  };

  const addCustomOption = () => {
    const trimmed = otherText.trim();
    if (!trimmed) return;
    const customId = `custom:${trimmed.toLowerCase().replace(/\s+/g, '-')}`;
    const existing = customOptions[section.id] || [];
    if (existing.some((c) => c.id === customId)) return;
    const newCustoms = [...existing, { id: customId, label: trimmed }];
    setCustomOptions((prev) => ({ ...prev, [section.id]: newCustoms }));
    const newIds = [...selectedIds.filter((id) => id !== OTHER_OPTION_ID), customId];
    setSelectedIds(newIds);
    setOtherInputs((prev) => ({ ...prev, [section.id]: '' }));
  };

  const removeCustomOption = (customId: string) => {
    const existing = customOptions[section.id] || [];
    setCustomOptions((prev) => ({ ...prev, [section.id]: existing.filter((c) => c.id !== customId) }));
    setSelectedIds(selectedIds.filter((id) => id !== customId));
  };

  const customs = customOptions[section.id] || [];

  return (
    <View className="bg-card rounded-2xl overflow-hidden" style={{ marginBottom: 12 }}>
      <Pressable onPress={onToggleExpand} className="flex-row items-center gap-3 p-4 active:opacity-60">
        <View className="w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: count > 0 ? 'rgba(22,163,89,0.12)' : dimBg }}>
          <SectionIcon name={section.iconName} selected={count > 0} />
        </View>
        <View className="flex-1 min-w-0">
          <Text className="text-foreground text-sm font-bold">{section.title}</Text>
          <Text className="text-muted-foreground text-xs mt-0.5" numberOfLines={1}>
            {count > 0 ? `${count} selected` : section.subtitle}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          {count > 0 && (
            <View className="bg-primary rounded-full w-5 h-5 items-center justify-center">
              <CheckIcon size={11} className="text-primary-foreground" />
            </View>
          )}
          <ChevronDownIcon size={16} className="text-muted-foreground"
            style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }} />
        </View>
      </Pressable>

      {isExpanded && (
        <View className="px-4 pb-4">
          <Text className="text-muted-foreground text-xs mb-3 leading-relaxed">{section.subtitle}</Text>
          <View className="flex-row flex-wrap gap-2">
            {section.options.map((option) => {
              const isSelected = selectedIds.includes(option.id);
              const isSkip = section.skipId === option.id;
              return (
                <Pressable key={option.id} onPress={() => toggleOption(option.id)}
                  className={`rounded-full px-3.5 py-2 active:scale-[0.97] ${isSkip ? 'border' : ''}`}
                  style={{
                    backgroundColor: isSelected ? 'rgba(22,163,89,1)' : isSkip ? 'transparent' : chipUnselectedBg,
                    borderColor: isSkip ? (isSelected ? 'rgba(22,163,89,1)' : skipBorderColor) : 'transparent',
                    borderWidth: isSkip ? 2 : 0,
                  }}>
                  <View className="flex-row items-center gap-1.5">
                    {isSelected && <CheckIcon size={11} color="#ffffff" />}
                    <Text className="text-xs font-semibold"
                      style={{ color: isSelected ? '#ffffff' : isSkip ? skipTextColor : chipUnselectedText }}>
                      {option.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}

            {/* Custom options (user-added) */}
            {customs.map((c) => (
              <Pressable key={c.id} onPress={() => removeCustomOption(c.id)}
                className="rounded-full px-3.5 py-2 flex-row items-center gap-1.5 active:scale-[0.97]"
                style={{ backgroundColor: customChipBg }}>
                <Text className="text-xs font-semibold" style={{ color: customChipText }}>{c.label}</Text>
                <Text style={{ fontSize: 10, color: customChipText, fontWeight: '700' }}>✕</Text>
              </Pressable>
            ))}

            {/* "Others" toggle chip */}
            {section.showOther && (
              <Pressable onPress={() => toggleOption(OTHER_OPTION_ID)}
                className="rounded-full px-3.5 py-2 active:scale-[0.97]"
                style={{
                  backgroundColor: isOtherSelected ? 'rgba(22,163,89,1)' : chipUnselectedBg,
                }}>
                <View className="flex-row items-center gap-1.5">
                  {isOtherSelected && <CheckIcon size={11} color="#ffffff" />}
                  <Text className="text-xs font-semibold"
                    style={{ color: isOtherSelected ? '#ffffff' : chipUnselectedText }}>
                    Others…
                  </Text>
                </View>
              </Pressable>
            )}
          </View>

          {/* "Others" text input */}
          {isOtherSelected && (
            <View className="mt-3 gap-2">
              <TextInput
                value={otherText}
                onChangeText={(t) => setOtherInputs((prev) => ({ ...prev, [section.id]: t }))}
                placeholder="Type a custom entry and press Enter…"
                placeholderTextColor={inputPlaceholder}
                returnKeyType="done"
                onSubmitEditing={addCustomOption}
                className="rounded-xl px-4 py-3 text-sm"
                style={{
                  backgroundColor: inputBg,
                  color: inputTextColor,
                  borderWidth: 1,
                  borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                }}
              />
              <Pressable onPress={addCustomOption}
                className="self-end bg-primary rounded-lg px-4 py-2 active:scale-[0.97]">
                <Text className="text-primary-foreground text-xs font-bold">Add</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export default function OnboardingScreen() {
  const { client } = useApp();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const [step, setStep] = useState(0);
  const [selectedLang, setSelectedLang] = useState(DEFAULT_LANGUAGE);
  const [expandedSection, setExpandedSection] = useState<ProfileSectionId | string | null>(null);
  const [otherInputs, setOtherInputs] = useState<Record<string, string>>({});
  const [customOptions, setCustomOptions] = useState<Record<string, { id: string; label: string }[]>>({});

  const [selections, setSelections] = useState<Record<string, string[]>>({
    health_goals: [],
    medical_conditions: [],
    food_allergies: [],
    lifestyle_diets: [],
    religious_preferences: [],
    ingredient_preferences: [],
    preferred_languages: buildPreferredLanguages(DEFAULT_LANGUAGE),
  });
  const [strictness, setStrictness] = useState('balanced');

  const updateSection = (sectionId: ProfileSectionId, ids: string[]) => {
    setSelections((prev) => ({ ...prev, [sectionId]: ids }));
    if (sectionId === 'preferred_languages' && ids[0]) {
      setSelectedLang(ids[0]);
    }
  };

  const completedSections = PROFILE_SECTIONS.filter(
    (s) => getSectionSelectedCount(s.id, selections) > 0
  ).length;
  const profileProgress = Math.round((completedSections / TOTAL_SECTIONS) * 100);

  const { data: existingProfile } = useQuery({
    queryKey: ['food-profile', user?.id],
    queryFn: async () => {
      const uid = user?.id || 'user-1';
      const { data, error } = await client
        .from('food_profiles')
        .select('*')
        .eq('user_id', uid)
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
    enabled: !!user?.id,
  });

  const saveProfile = useMutation({
    mutationFn: async () => {
      const now = new Date().toISOString();
      const payload = {
        user_id: user?.id || 'user-1',
        health_goals_json: selections.health_goals,
        medical_conditions_json: selections.medical_conditions,
        food_allergies_json: selections.food_allergies,
        lifestyle_diets_json: selections.lifestyle_diets,
        religious_preferences_json: selections.religious_preferences,
        ingredient_preferences_json: selections.ingredient_preferences,
        preferred_languages_json: selections.preferred_languages,
        strictness,
      };

      const uid = user?.id || 'user-1';
      if (existingProfile) {
        const { error } = await client
          .from('food_profiles')
          .update({ ...payload, updated_at: now } as any)
          .eq('user_id', uid);
        if (error) throw error;
      } else {
        const { error } = await client
          .from('food_profiles')
          .insert({ id: crypto.randomUUID(), ...payload } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      router.push('/scanner');
    },
  });

  const chooseLanguage = (langId: string) => {
    setSelectedLang(langId);
    setSelections((prev) => ({
      ...prev,
      preferred_languages: buildPreferredLanguages(langId, prev.preferred_languages),
    }));
  };

  const handleContinue = () => {
    setSelections((prev) => ({
      ...prev,
      preferred_languages: buildPreferredLanguages(selectedLang, prev.preferred_languages),
    }));
    setStep(1);
  };
  const handleFinish = () => saveProfile.mutate();

  const inputBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const radioBorder = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
  const strictBgUnselected = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)';
  const langCodeColor = isDark ? 'rgba(52,211,153,1)' : 'rgba(22,163,89,1)';
  const langCodeBg = isDark ? 'rgba(52,211,153,0.15)' : 'rgba(22,163,89,0.15)';
  const langUnselectedBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const langUnselectedText = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';

  if (step === 0) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
          <LinearGradient colors={['rgba(22,163,89,0.12)', 'rgba(22,163,89,0.0)']}
            style={{ paddingTop: 40, paddingBottom: 24, paddingHorizontal: 20 }}>
            <View className="flex-row items-center gap-3 mb-6">
              <View className="w-12 h-12 rounded-2xl bg-primary items-center justify-center">
                <ScanLineIcon size={26} className="text-primary-foreground" />
              </View>
              <View>
                <Text className="text-foreground text-xl font-bold tracking-tight">NutriLens</Text>
                <Text className="text-muted-foreground text-xs">Know what you eat — in any language</Text>
              </View>
            </View>
          </LinearGradient>
          <View className="px-5 pt-4 gap-5">
            <View>
              <View className="flex-row items-center gap-2 mb-2">
                <LanguagesIcon size={18} className="text-primary" />
                <Text className="text-muted-foreground text-xs uppercase tracking-wider">Choose your language</Text>
              </View>
              <Text className="text-foreground text-3xl font-bold tracking-tight">What language do you read in?</Text>
              <Text className="text-muted-foreground text-sm mt-2">Ingredient lists will be translated into this language.</Text>
            </View>
            <View className="gap-3">
              {LANGUAGES.map((lang) => {
                const isSelected = selectedLang === lang.id;
                return (
                  <Pressable key={lang.id} onPress={() => chooseLanguage(lang.id)}>
                    className="flex-row items-center gap-4 bg-card rounded-2xl p-4 active:scale-[0.98]"
                    style={{ borderWidth: 2, borderColor: isSelected ? 'rgba(22,163,89,1)' : 'rgba(0,0,0,0)' }}>
                    <View className="w-11 h-11 rounded-xl items-center justify-center"
                      style={{ backgroundColor: isSelected ? langCodeBg : langUnselectedBg }}>
                      <Text className="text-base font-bold" style={{ color: isSelected ? langCodeColor : langUnselectedText }}>
                        {lang.code}
                      </Text>
                    </View>
                    <Text className="text-foreground text-base font-semibold flex-1">{lang.nativeLabel}</Text>
                    {isSelected && (
                      <View className="w-6 h-6 rounded-full bg-primary items-center justify-center">
                        <CheckIcon size={14} className="text-primary-foreground" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            <View className="bg-card rounded-xl p-4 flex-row items-center gap-3">
              <View className="w-10 h-10 rounded-full bg-primary/10 items-center justify-center">
                <ScanLineIcon size={18} className="text-primary" />
              </View>
              <View className="flex-1">
                <Text className="text-foreground text-sm font-semibold">Next: Build Your Food Profile</Text>
                <Text className="text-muted-foreground text-xs">Tell us your goals, preferences & dietary needs</Text>
              </View>
            </View>
          </View>
        </ScrollView>
        <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
          <Pressable onPress={handleContinue}
            className="bg-primary rounded-xl py-4 px-6 flex-row items-center justify-center gap-2 active:scale-[0.98]">
            <Text className="text-primary-foreground text-base font-bold">Build My Food Profile</Text>
            <ChevronRightIcon size={20} className="text-primary-foreground" />
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  /* ── Step 1: Food Profile Builder ── */
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <View className="px-5 pt-3 pb-2">
        <View className="flex-row items-center justify-between mb-2">
          <View className="flex-row items-center gap-2">
            <View className="w-9 h-9 rounded-xl bg-primary items-center justify-center">
              <ScanLineIcon size={18} className="text-primary-foreground" />
            </View>
            <Text className="text-foreground text-lg font-bold tracking-tight">NutriLens</Text>
          </View>
          <Text className="text-muted-foreground text-xs">{completedSections}/{TOTAL_SECTIONS} sections</Text>
        </View>
        <View className="h-1.5 rounded-full bg-muted overflow-hidden">
          <View className="h-full rounded-full bg-primary" style={{ width: `${profileProgress}%` }} />
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, paddingBottom: 140 }}
        showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View className="mb-4">
          <Text className="text-foreground text-2xl font-bold tracking-tight">Your Food Profile</Text>
          <Text className="text-muted-foreground text-sm mt-1">
            This powers every personalized decision NutriLens makes. Set what matters to you — skip what doesn't.
          </Text>
        </View>

        {PROFILE_SECTIONS.map((section) => (
          <SectionCard key={section.id} section={section}
            selectedIds={selections[section.id] ?? []}
            setSelectedIds={(ids) => updateSection(section.id, ids)}
            isExpanded={expandedSection === section.id}
            onToggleExpand={() => setExpandedSection(expandedSection === section.id ? null : section.id)}
            isDark={isDark}
            otherInputs={otherInputs}
            setOtherInputs={setOtherInputs}
            customOptions={customOptions}
            setCustomOptions={setCustomOptions}
          />
        ))}

        {/* Strictness */}
        <View className="bg-card rounded-2xl overflow-hidden" style={{ marginBottom: 12 }}>
          <Pressable onPress={() => setExpandedSection(expandedSection === 'strictness' ? null : 'strictness')}
            className="flex-row items-center gap-3 p-4 active:opacity-60">
            <View className="w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: 'rgba(22,163,89,0.12)' }}>
              <TargetIcon size={20} className="text-primary" />
            </View>
            <View className="flex-1 min-w-0">
              <Text className="text-foreground text-sm font-bold">Recommendation Strictness</Text>
              <Text className="text-muted-foreground text-xs" numberOfLines={1}>
                {STRICTNESS_OPTIONS.find((o) => o.id === strictness)?.label || 'Balanced'}
              </Text>
            </View>
            <ChevronDownIcon size={16} className="text-muted-foreground"
              style={{ transform: [{ rotate: expandedSection === 'strictness' ? '180deg' : '0deg' }] }} />
          </Pressable>
          {expandedSection === 'strictness' && (
            <View className="px-4 pb-4 gap-2">
              <Text className="text-muted-foreground text-xs mb-2 leading-relaxed">
                How strict should NutriLens be when evaluating products?
              </Text>
              {STRICTNESS_OPTIONS.map((option) => {
                const isSelected = strictness === option.id;
                return (
                  <Pressable key={option.id} onPress={() => setStrictness(option.id)}
                    className="rounded-xl p-3 flex-row items-center gap-3 active:scale-[0.98]"
                    style={{
                      backgroundColor: isSelected ? 'rgba(22,163,89,0.08)' : strictBgUnselected,
                      borderWidth: 2,
                      borderColor: isSelected ? 'rgba(22,163,89,1)' : 'rgba(0,0,0,0)',
                    }}>
                    <View className="w-5 h-5 rounded-full items-center justify-center"
                      style={{
                        backgroundColor: isSelected ? 'rgba(22,163,89,1)' : 'transparent',
                        borderWidth: 2,
                        borderColor: isSelected ? 'rgba(22,163,89,1)' : radioBorder,
                      }}>
                      {isSelected && <CheckIcon size={11} color="#ffffff" />}
                    </View>
                    <View className="flex-1">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-foreground text-sm font-bold">{option.label}</Text>
                        {option.recommended && (
                          <View className="rounded-full px-2 py-0.5" style={{ backgroundColor: 'rgba(22,163,89,0.15)' }}>
                            <Text style={{ fontSize: 9, fontWeight: '700', color: 'rgba(22,163,89,1)' }}>RECOMMENDED</Text>
                          </View>
                        )}
                      </View>
                      <Text className="text-muted-foreground text-xs mt-0.5">{option.description}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
        <Pressable onPress={handleFinish} disabled={saveProfile.isPending}
          className="bg-primary rounded-xl py-4 px-6 items-center active:scale-[0.98]">
          <Text className="text-primary-foreground text-base font-bold">
            {saveProfile.isPending ? 'Saving…' : 'Save Profile & Start Scanning'}
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push('/scanner')} className="mt-3 py-2 items-center">
          <Text className="text-muted-foreground text-sm">Skip for now — I'll set it up later</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
