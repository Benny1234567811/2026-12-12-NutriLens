import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  HeartIcon,
  ActivityIcon,
  AlertTriangleIcon,
  LeafIcon,
  ShieldCheckIcon,
  BananaIcon,
  LanguagesIcon,
  TargetIcon,
  ScanLineIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import { useApp, useAuth, useTheme } from '@/src/hooks';
import {
  PROFILE_SECTIONS,
  STRICTNESS_OPTIONS,
  OTHER_OPTION_ID,
  getSectionSelectedCount,
  getSectionLabel,
  type ProfileSectionId,
} from '@/src/lib/profile-options';

cssInterop(ChevronLeftIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ChevronDownIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(HeartIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ActivityIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(AlertTriangleIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LeafIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ShieldCheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(BananaIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LanguagesIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(TargetIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ScanLineIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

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

export default function ProfileSettingsScreen() {
  const { client } = useApp();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const queryClient = useQueryClient();
  const [expandedSection, setExpandedSection] = useState<ProfileSectionId | string | null>(null);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [strictness, setStrictness] = useState('balanced');
  const [isDirty, setIsDirty] = useState(false);
  const [otherInputs, setOtherInputs] = useState<Record<string, string>>({});
  const [customOptions, setCustomOptions] = useState<Record<string, { id: string; label: string }[]>>({});

  const { data: profile, isLoading } = useQuery({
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

  useEffect(() => {
    if (profile) {
      const newSelections: Record<string, string[]> = {
        health_goals: parseJsonArray(profile.health_goals_json),
        medical_conditions: parseJsonArray(profile.medical_conditions_json),
        food_allergies: parseJsonArray(profile.food_allergies_json),
        lifestyle_diets: parseJsonArray(profile.lifestyle_diets_json),
        religious_preferences: parseJsonArray(profile.religious_preferences_json),
        ingredient_preferences: parseJsonArray(profile.ingredient_preferences_json),
        preferred_languages: parseJsonArray(profile.preferred_languages_json),
      };
      setSelections(newSelections);

      // Rebuild custom options from stored selections
      const newCustoms: Record<string, { id: string; label: string }[]> = {};
      for (const [key, ids] of Object.entries(newSelections)) {
        const customIds = ids.filter((id) => id.startsWith('custom:'));
        if (customIds.length > 0) {
          const section = PROFILE_SECTIONS.find((s) => s.id === key);
          newCustoms[key] = customIds.map((id) => ({
            id,
            label: id.replace(/^custom:/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          }));
        }
      }
      setCustomOptions(newCustoms);

      setStrictness(profile.strictness || 'balanced');
    }
  }, [profile]);

  const updateSection = (sectionId: ProfileSectionId, ids: string[]) => {
    setSelections((prev) => ({ ...prev, [sectionId]: ids }));
    setIsDirty(true);
  };

  const addCustomOption = (sectionId: ProfileSectionId) => {
    const trimmed = (otherInputs[sectionId] || '').trim();
    if (!trimmed) return;
    const customId = `custom:${trimmed.toLowerCase().replace(/\s+/g, '-')}`;
    const existing = customOptions[sectionId] || [];
    if (existing.some((c) => c.id === customId)) return;
    const newCustoms = [...existing, { id: customId, label: trimmed }];
    setCustomOptions((prev) => ({ ...prev, [sectionId]: newCustoms }));
    const current = selections[sectionId] || [];
    updateSection(sectionId, [...current.filter((id) => id !== OTHER_OPTION_ID), customId]);
    setOtherInputs((prev) => ({ ...prev, [sectionId]: '' }));
  };

  const removeCustomOption = (sectionId: ProfileSectionId, customId: string) => {
    const existing = customOptions[sectionId] || [];
    setCustomOptions((prev) => ({ ...prev, [sectionId]: existing.filter((c) => c.id !== customId) }));
    const current = selections[sectionId] || [];
    updateSection(sectionId, current.filter((id) => id !== customId));
  };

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
      if (profile) {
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
      queryClient.invalidateQueries({ queryKey: ['food-profile', user?.id] });
      setIsDirty(false);
    },
  });

  if (isLoading) {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="rgba(22,163,89,1)" />
      </SafeAreaView>
    );
  }

  // ── Dark-mode aware colors ──
  const dimBg = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
  const chipUnselectedBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const chipUnselectedText = isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.7)';
  const skipTextColor = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
  const skipBorderColor = isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
  const strictBgUnselected = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)';
  const radioBorder = isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)';
  const customChipBg = isDark ? 'rgba(52,211,153,0.15)' : 'rgba(22,163,89,0.1)';
  const customChipText = isDark ? 'rgba(52,211,153,1)' : 'rgba(22,163,89,1)';
  const inputBg = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
  const inputTextColor = isDark ? '#FFFFFF' : '#000000';
  const inputPlaceholder = isDark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-3">
        <Pressable onPress={() => router.back()}
          className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
          <ChevronLeftIcon size={20} className="text-foreground" />
        </Pressable>
        <View className="items-center">
          <Text className="text-foreground text-sm font-bold">Food Profile</Text>
          <Text className="text-muted-foreground text-[10px]">
            {isDirty ? 'Unsaved changes' : 'Up to date'}
          </Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View className="mb-4">
          <Text className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Personal Food Profile</Text>
          <Text className="text-foreground text-2xl font-bold tracking-tight">Your preferences power every scan.</Text>
          <Text className="text-muted-foreground text-sm mt-1">Edit anytime. Changes apply to future scans immediately.</Text>
        </View>

        {PROFILE_SECTIONS.map((section) => {
          const selIds = selections[section.id] ?? [];
          const isExpanded = expandedSection === section.id;
          const label = getSectionLabel(section.id, selections);
          const count = getSectionSelectedCount(section.id, selections);
          const isOtherSelected = selIds.includes(OTHER_OPTION_ID);
          const otherText = otherInputs[section.id] || '';
          const customs = customOptions[section.id] || [];

          return (
            <View key={section.id} className="bg-card rounded-2xl overflow-hidden" style={{ marginBottom: 12 }}>
              <Pressable onPress={() => setExpandedSection(isExpanded ? null : section.id)}
                className="flex-row items-center gap-3 p-4 active:opacity-60">
                <View className="w-10 h-10 rounded-xl items-center justify-center"
                  style={{ backgroundColor: count > 0 ? 'rgba(22,163,89,0.12)' : dimBg }}>
                  <SectionIcon name={section.iconName} selected={count > 0} />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className="text-foreground text-sm font-bold">{section.title}</Text>
                  <Text className="text-muted-foreground text-xs" numberOfLines={1}>{label}</Text>
                </View>
                {count > 0 && (
                  <View className="bg-primary rounded-full w-5 h-5 items-center justify-center">
                    <CheckIcon size={11} className="text-primary-foreground" />
                  </View>
                )}
                <ChevronDownIcon size={16} className="text-muted-foreground"
                  style={{ transform: [{ rotate: isExpanded ? '180deg' : '0deg' }] }} />
              </Pressable>

              {isExpanded && (
                <View className="px-4 pb-4">
                  <Text className="text-muted-foreground text-xs mb-3 leading-relaxed">{section.subtitle}</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {section.options.map((option) => {
                      const isSelected = selIds.includes(option.id);
                      const isSkip = section.skipId === option.id;
                      return (
                        <Pressable key={option.id}
                          onPress={() => {
                            if (option.id === OTHER_OPTION_ID) {
                              const newIds = selIds.includes(OTHER_OPTION_ID)
                                ? selIds.filter((id) => id !== OTHER_OPTION_ID)
                                : [...selIds, OTHER_OPTION_ID];
                              updateSection(section.id, newIds);
                            } else if (isSkip) {
                              updateSection(section.id, [option.id]);
                            } else {
                              const withoutSkip = selIds.filter(
                                (id) => section.skipId === undefined || id !== section.skipId
                              );
                              const newIds = withoutSkip.includes(option.id)
                                ? withoutSkip.filter((id) => id !== option.id)
                                : [...withoutSkip, option.id];
                              updateSection(section.id, newIds);
                            }
                          }}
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
                      <Pressable key={c.id} onPress={() => removeCustomOption(section.id, c.id)}
                        className="rounded-full px-3.5 py-2 flex-row items-center gap-1.5 active:scale-[0.97]"
                        style={{ backgroundColor: customChipBg }}>
                        <Text className="text-xs font-semibold" style={{ color: customChipText }}>{c.label}</Text>
                        <Text style={{ fontSize: 10, color: customChipText, fontWeight: '700' }}>✕</Text>
                      </Pressable>
                    ))}

                    {/* "Others" toggle chip */}
                    {section.showOther && (
                      <Pressable onPress={() => {
                        const newIds = selIds.includes(OTHER_OPTION_ID)
                          ? selIds.filter((id) => id !== OTHER_OPTION_ID)
                          : [...selIds, OTHER_OPTION_ID];
                        updateSection(section.id, newIds);
                      }}
                        className="rounded-full px-3.5 py-2 active:scale-[0.97]"
                        style={{ backgroundColor: isOtherSelected ? 'rgba(22,163,89,1)' : chipUnselectedBg }}>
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
                        onSubmitEditing={() => addCustomOption(section.id)}
                        className="rounded-xl px-4 py-3 text-sm"
                        style={{
                          backgroundColor: inputBg,
                          color: inputTextColor,
                          borderWidth: 1,
                          borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                        }}
                      />
                      <Pressable onPress={() => addCustomOption(section.id)}
                        className="self-end bg-primary rounded-lg px-4 py-2 active:scale-[0.97]">
                        <Text className="text-primary-foreground text-xs font-bold">Add</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {/* Strictness */}
        <View className="bg-card rounded-2xl overflow-hidden" style={{ marginBottom: 12 }}>
          <Pressable onPress={() => setExpandedSection(expandedSection === 'strictness' ? null : 'strictness')}
            className="flex-row items-center gap-3 p-4 active:opacity-60">
            <View className="w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: 'rgba(22,163,89,0.12)' }}>
              <TargetIcon size={20} className="text-primary" />
            </View>
            <View className="flex-1">
              <Text className="text-foreground text-sm font-bold">Recommendation Strictness</Text>
              <Text className="text-muted-foreground text-xs">
                {STRICTNESS_OPTIONS.find((o) => o.id === strictness)?.label || 'Balanced'}
              </Text>
            </View>
            <ChevronDownIcon size={16} className="text-muted-foreground"
              style={{ transform: [{ rotate: expandedSection === 'strictness' ? '180deg' : '0deg' }] }} />
          </Pressable>
          {expandedSection === 'strictness' && (
            <View className="px-4 pb-4 gap-2">
              {STRICTNESS_OPTIONS.map((option) => {
                const isSelected = strictness === option.id;
                return (
                  <Pressable key={option.id}
                    onPress={() => { setStrictness(option.id); setIsDirty(true); }}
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

      {isDirty && (
        <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
          <Pressable onPress={() => saveProfile.mutate()} disabled={saveProfile.isPending}
            className="bg-primary rounded-xl py-4 items-center active:scale-[0.98]">
            <Text className="text-primary-foreground text-base font-bold">
              {saveProfile.isPending ? 'Saving…' : 'Save Changes'}
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function parseJsonArray(value: any): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return []; }
  }
  return [];
}
