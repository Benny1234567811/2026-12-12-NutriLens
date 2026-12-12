import { SUPPORTED_LANGUAGES } from '@/src/lib/languages';
import {
  HeartIcon
  ActivityIcon,
  ScaleIcon,
  BrainIcon,
  FlameIcon,
  ShieldCheckIcon,
  LeafIcon,
  AlertTriangleIcon,
  LanguagesIcon,
  BananaIcon,
  AppleIcon,
  FishIcon,
  WheatIcon,
  MilkIcon,
  EggIcon,
  NutIcon,
  ShellfishIcon,
  CookieIcon,
} from 'lucide-react-native';

export type ProfileSectionId =
  | 'health_goals'
  | 'medical_conditions'
  | 'food_allergies'
  | 'lifestyle_diets'
  | 'religious_preferences'
  | 'ingredient_preferences'
  | 'preferred_languages';

export interface ProfileOption {
  id: string;
  label: string;
  description?: string;
}

export const OTHER_OPTION_ID = 'other';

export interface ProfileSection {
  id: ProfileSectionId;
  title: string;
  subtitle: string;
  iconName: string;
  options: ProfileOption[];
  allowMultiple: boolean;
  showSkip?: boolean;
  skipId?: string;
  showOther?: boolean;
}

export const PROFILE_SECTIONS: ProfileSection[] = [
  {
    id: 'health_goals',
    title: 'Health Goals',
    subtitle: 'What do you want to achieve with your diet?',
    iconName: 'heart',
    showOther: true,
    allowMultiple: true,
    options: [
      { id: 'lose-weight', label: 'Lose Weight' },
      { id: 'maintain-weight', label: 'Maintain Weight' },
      { id: 'gain-weight', label: 'Gain Weight' },
      { id: 'build-muscle', label: 'Build Muscle' },
      { id: 'heart-health', label: 'Heart Health' },
      { id: 'gut-health', label: 'Gut Health' },
      { id: 'healthy-aging', label: 'Healthy Aging' },
      { id: 'lower-blood-sugar', label: 'Lower Blood Sugar' },
      { id: 'reduce-sodium', label: 'Reduce Sodium' },
      { id: 'lower-cholesterol', label: 'Lower Cholesterol' },
      { id: 'general-healthy-eating', label: 'General Healthy Eating' },
    ],
  },
  {
    id: 'medical_conditions',
    title: 'Medical Conditions',
    subtitle: 'Let us know if you have any health conditions we should watch out for.',
    iconName: 'activity',
    showOther: true,
    allowMultiple: true,
    showSkip: true,
    skipId: 'no-conditions',
    options: [
      { id: 'diabetes', label: 'Diabetes' },
      { id: 'prediabetes', label: 'Prediabetes' },
      { id: 'high-blood-pressure', label: 'High Blood Pressure' },
      { id: 'high-cholesterol', label: 'High Cholesterol' },
      { id: 'kidney-disease', label: 'Kidney Disease' },
      { id: 'fatty-liver', label: 'Fatty Liver' },
      { id: 'ibs', label: 'IBS' },
      { id: 'gerd', label: 'GERD' },
      { id: 'celiac-disease', label: 'Celiac Disease' },
      { id: 'gout', label: 'Gout' },
    ],
  },
  {
    id: 'food_allergies',
    title: 'Food Allergies',
    subtitle: 'We will flag any product containing these allergens.',
    iconName: 'alert',
    showOther: true,
    allowMultiple: true,
    showSkip: true,
    skipId: 'no-allergies',
    options: [
      { id: 'milk', label: 'Milk' },
      { id: 'egg', label: 'Egg' },
      { id: 'peanut', label: 'Peanut' },
      { id: 'tree-nuts', label: 'Tree Nuts' },
      { id: 'soy', label: 'Soy' },
      { id: 'fish', label: 'Fish' },
      { id: 'shellfish', label: 'Shellfish' },
      { id: 'sesame', label: 'Sesame' },
      { id: 'wheat', label: 'Wheat' },
      { id: 'gluten', label: 'Gluten' },
      { id: 'celery', label: 'Celery' },
      { id: 'mustard', label: 'Mustard' },
      { id: 'sulfites', label: 'Sulfites' },
      { id: 'lupin', label: 'Lupin' },
      { id: 'molluscs', label: 'Molluscs' },
    ],
  },
  {
    id: 'lifestyle_diets',
    title: 'Lifestyle Diets',
    subtitle: 'Do you follow any specific eating pattern?',
    iconName: 'leaf',
    showOther: true,
    allowMultiple: true,
    showSkip: true,
    skipId: 'none',
    options: [
      { id: 'vegetarian', label: 'Vegetarian' },
      { id: 'vegan', label: 'Vegan' },
      { id: 'mediterranean', label: 'Mediterranean' },
      { id: 'pescatarian', label: 'Pescatarian' },
      { id: 'flexitarian', label: 'Flexitarian' },
      { id: 'keto', label: 'Keto' },
      { id: 'paleo', label: 'Paleo' },
      { id: 'dash', label: 'DASH' },
      { id: 'carnivore', label: 'Carnivore' },
      { id: 'whole-food-plant-based', label: 'Whole Food Plant Based' },
      { id: 'clean-eating', label: 'Clean Eating' },
    ],
  },
  {
    id: 'religious_preferences',
    title: 'Religious & Cultural',
    subtitle: 'Any religious or cultural food preferences?',
    iconName: 'shield',
    showOther: true,
    allowMultiple: true,
    showSkip: true,
    skipId: 'none',
    options: [
      { id: 'halal', label: 'Halal' },
      { id: 'kosher', label: 'Kosher' },
      { id: 'buddhist-vegetarian', label: 'Buddhist Vegetarian' },
      { id: 'jain', label: 'Jain' },
      { id: 'no-pork', label: 'No Pork' },
      { id: 'alcohol-free', label: 'Alcohol Free' },
    ],
  },
  {
    id: 'ingredient_preferences',
    title: 'Ingredient Preferences',
    subtitle: 'Choose ingredients you prefer to avoid.',
    iconName: 'banana',
    showOther: true,
    allowMultiple: true,
    showSkip: true,
    skipId: 'none',
    options: [
      { id: 'artificial-sweeteners', label: 'Artificial Sweeteners' },
      { id: 'artificial-colours', label: 'Artificial Colours' },
      { id: 'artificial-preservatives', label: 'Artificial Preservatives' },
      { id: 'msg', label: 'MSG' },
      { id: 'palm-oil', label: 'Palm Oil' },
      { id: 'high-fructose-corn-syrup', label: 'High Fructose Corn Syrup' },
      { id: 'hydrogenated-oils', label: 'Hydrogenated Oils' },
      { id: 'titanium-dioxide', label: 'Titanium Dioxide' },
      { id: 'artificial-flavours', label: 'Artificial Flavours' },
    ],
  },
  {
    id: 'preferred_languages',
    title: 'Preferred Languages',
    subtitle: 'We will translate results into these languages.',
    iconName: 'languages',
    showOther: false,
    allowMultiple: true,
    options: SUPPORTED_LANGUAGES.map((lang) => ({
      id: lang.id,
      label: lang.label,
    })),
  },
];

export const STRICTNESS_OPTIONS = [
  {
    id: 'balanced',
    label: 'Balanced',
    description: 'Science-based recommendations. Weighs both benefits and risks.',
    recommended: true,
  },
  {
    id: 'strict',
    label: 'Strict',
    description: 'Flags every additive and concern. Fewer foods pass.',
    recommended: false,
  },
  {
    id: 'relaxed',
    label: 'Relaxed',
    description: 'Only flags major concerns. More foods pass.',
    recommended: false,
  },
];

export function getSectionSelectedCount(
  sectionId: ProfileSectionId,
  selections: Record<string, string[]>
): number {
  const items = selections[sectionId] ?? [];
  const section = PROFILE_SECTIONS.find((s) => s.id === sectionId);
  if (section?.skipId && items.includes(section.skipId)) return 0;
  return items.length;
}

export function getSectionLabel(
  sectionId: ProfileSectionId,
  selections: Record<string, string[]>
): string {
  const section = PROFILE_SECTIONS.find((s) => s.id === sectionId);
  const items = selections[sectionId] ?? [];

  if (!section) return '';

  if (section.skipId && items.includes(section.skipId)) {
    const skipOption = section.options.find((o) => o.id === section.skipId);
    return skipOption ? `No ${section.title}` : 'None';
  }

  const labels = items
    .map((id) => section.options.find((o) => o.id === id)?.label)
    .filter(Boolean) as string[];

  if (labels.length === 0) return 'Not set';
  if (labels.length <= 3) return labels.join(', ');
  return `${labels.slice(0, 3).join(', ')} +${labels.length - 3} more`;
}

export const TOTAL_SECTIONS = PROFILE_SECTIONS.length; // 7 sections (strictness is separate)
