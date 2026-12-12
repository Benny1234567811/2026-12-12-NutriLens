import { useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  ChevronLeftIcon,
  BugIcon,
  LightbulbIcon,
  MessageSquareIcon,
  ThumbsUpIcon,
  SendIcon,
  CheckIcon,
} from 'lucide-react-native';
import { cssInterop } from 'nativewind';

cssInterop(ChevronLeftIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(BugIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(LightbulbIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(MessageSquareIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(ThumbsUpIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(SendIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });
cssInterop(CheckIcon, { className: { target: 'style', nativeStyleToProp: { color: true } } });

const TYPES = [
  { id: 'bug', label: 'Report a Bug', icon: BugIcon, desc: 'Something is broken or not working correctly', color: 'rgba(220,38,38,1)', bg: 'rgba(220,38,38,0.08)' },
  { id: 'feature', label: 'Suggest a Feature', icon: LightbulbIcon, desc: 'An idea to make NutriLens better', color: 'rgba(234,179,8,1)', bg: 'rgba(234,179,8,0.08)' },
  { id: 'recommendation_helpful', label: 'Rate a Recommendation', icon: ThumbsUpIcon, desc: 'Was the decision report accurate?', color: 'rgba(22,163,89,1)', bg: 'rgba(22,163,89,0.08)' },
  { id: 'general', label: 'General Feedback', icon: MessageSquareIcon, desc: 'Share your thoughts about NutriLens', color: 'rgba(59,130,246,1)', bg: 'rgba(59,130,246,0.08)' },
];

export default function FeedbackScreen() {
  const [step, setStep] = useState<'select' | 'form' | 'done'>('select');
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const API_URL = process.env.EXPO_PUBLIC_API_URL;

  const handleTypeSelect = (typeId: string) => {
    setSelectedType(typeId);
    setStep('form');
  };

  const handleSubmit = async () => {
    if (!message.trim()) {
      setError('Please enter a message.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_URL}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: selectedType,
          message: message.trim(),
          rating: rating || undefined,
        }),
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error);
      setStep('done');
    } catch (err: any) {
      setError(err.message || 'Unable to send feedback. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const typeConfig = TYPES.find((t) => t.id === selectedType);

  // ── DONE STATE ──
  if (step === 'done') {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <View className="flex-row items-center px-5 py-3">
          <Pressable onPress={() => router.back()} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
            <ChevronLeftIcon size={20} className="text-foreground" />
          </Pressable>
        </View>
        <View className="flex-1 items-center justify-center gap-4 px-10">
          <View className="w-20 h-20 rounded-full items-center justify-center" style={{ backgroundColor: 'rgba(22,163,89,0.1)' }}>
            <CheckIcon size={36} style={{ color: 'rgba(22,163,89,1)' }} />
          </View>
          <Text className="text-foreground text-2xl font-bold tracking-tight text-center">Thank You!</Text>
          <Text className="text-muted-foreground text-sm text-center leading-relaxed">
            Your feedback helps us make NutriLens better for everyone. We review every submission.
          </Text>
          <Pressable onPress={() => router.back()} className="bg-primary rounded-xl py-3.5 px-8 mt-4 active:scale-[0.98]">
            <Text className="text-primary-foreground text-sm font-bold">Back to App</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ── SELECT TYPE STATE ──
  if (step === 'select') {
    return (
      <SafeAreaView edges={['top']} className="flex-1 bg-background">
        <View className="flex-row items-center px-5 py-3">
          <Pressable onPress={() => router.back()} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
            <ChevronLeftIcon size={20} className="text-foreground" />
          </Pressable>
          <Text className="text-foreground text-lg font-bold ml-3">Send Feedback</Text>
        </View>
        <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 40 }}>
          <Text className="text-foreground text-2xl font-bold tracking-tight mt-6 mb-2">
            What would you like to share?
          </Text>
          <Text className="text-muted-foreground text-sm mb-6">
            Choose a category below. Your feedback goes directly to the NutriLens team.
          </Text>
          <View className="gap-3">
            {TYPES.map((t) => {
              const Icon = t.icon;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => handleTypeSelect(t.id)}
                  className="bg-card rounded-2xl p-4 flex-row items-center gap-4 active:scale-[0.98]"
                >
                  <View className="w-11 h-11 rounded-xl items-center justify-center" style={{ backgroundColor: t.bg }}>
                    <Icon size={22} style={{ color: t.color }} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-foreground text-sm font-bold">{t.label}</Text>
                    <Text className="text-muted-foreground text-xs mt-0.5">{t.desc}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── FORM STATE ──
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      <View className="flex-row items-center px-5 py-3">
        <Pressable onPress={() => setStep('select')} className="w-10 h-10 rounded-full items-center justify-center bg-card active:scale-[0.97]">
          <ChevronLeftIcon size={20} className="text-foreground" />
        </Pressable>
        <Text className="text-foreground text-lg font-bold ml-3">{typeConfig?.label || 'Feedback'}</Text>
      </View>
      <ScrollView className="flex-1 px-5" contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        {/* Type badge */}
        {typeConfig && (
          <View className="flex-row items-center gap-3 mb-6 mt-2">
            <View className="w-10 h-10 rounded-xl items-center justify-center" style={{ backgroundColor: typeConfig.bg }}>
              <typeConfig.icon size={20} style={{ color: typeConfig.color }} />
            </View>
            <Text className="text-muted-foreground text-sm flex-1">{typeConfig.desc}</Text>
          </View>
        )}

        {/* Rating for recommendation feedback */}
        {selectedType === 'recommendation_helpful' && (
          <View className="mb-5">
            <Text className="text-foreground text-sm font-semibold mb-3">Was the recommendation helpful?</Text>
            <View className="flex-row gap-3">
              {[
                { id: 'yes', label: 'Yes, helpful', color: 'rgba(22,163,89,1)', bg: 'rgba(22,163,89,0.08)' },
                { id: 'partially', label: 'Partially', color: 'rgba(234,179,8,1)', bg: 'rgba(234,179,8,0.08)' },
                { id: 'no', label: 'No, not helpful', color: 'rgba(220,38,38,1)', bg: 'rgba(220,38,38,0.08)' },
              ].map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => setRating(opt.id)}
                  className="flex-1 rounded-xl items-center py-3 px-2 active:scale-[0.97]"
                  style={{
                    backgroundColor: rating === opt.id ? opt.bg : 'rgba(0,0,0,0.03)',
                    borderWidth: rating === opt.id ? 1.5 : 0,
                    borderColor: rating === opt.id ? opt.color : 'transparent',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: rating === opt.id ? opt.color : 'rgba(100,100,100,1)' }}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* Message input */}
        <View className="mb-5">
          <Text className="text-foreground text-sm font-semibold mb-3">Your message</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder={
              selectedType === 'bug'
                ? "Describe what happened and what you expected..."
                : selectedType === 'feature'
                  ? "Describe the feature you'd like to see..."
                  : "Share your thoughts..."
            }
            placeholderTextColor="rgba(150,150,150,0.7)"
            multiline
            numberOfLines={5}
            textAlignVertical="top"
            className="bg-card rounded-xl px-4 py-3.5 text-foreground text-sm"
            style={{ minHeight: 120, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' }}
          />
          <Text className="text-muted-foreground text-[10px] mt-1.5 text-right">{message.length}/2000</Text>
        </View>

        {error && (
          <View className="bg-destructive/10 rounded-xl p-3 mb-4">
            <Text className="text-destructive text-xs">{error}</Text>
          </View>
        )}
      </ScrollView>

      {/* Submit button */}
      <View className="absolute bottom-0 left-0 right-0 px-5 pb-8 pt-4 bg-background">
        <Pressable
          onPress={handleSubmit}
          disabled={isSubmitting || !message.trim()}
          className="bg-primary rounded-xl py-4 items-center flex-row justify-center gap-2 active:scale-[0.98]"
          style={{ opacity: isSubmitting || !message.trim() ? 0.5 : 1 }}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <SendIcon size={18} className="text-primary-foreground" />
          )}
          <Text className="text-primary-foreground text-base font-bold">
            {isSubmitting ? 'Sending…' : 'Send Feedback'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
