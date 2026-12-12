export const SUPPORTED_LANGUAGES = [
  { id: 'en', label: 'English', nativeLabel: 'English', code: 'EN' },
  { id: 'zh-TW', label: 'Traditional Chinese (繁體中文)', nativeLabel: '繁體中文', code: '繁' },
  { id: 'zh-CN', label: 'Simplified Chinese (简体中文)', nativeLabel: '简体中文', code: '简' },
  { id: 'ja', label: 'Japanese (日本語)', nativeLabel: '日本語', code: '日' },
  { id: 'ko', label: 'Korean (한국어)', nativeLabel: '한국어', code: '한' },
  { id: 'th', label: 'Thai (ไทย)', nativeLabel: 'ไทย', code: 'ไทย' },
  { id: 'vi', label: 'Vietnamese (Tiếng Việt)', nativeLabel: 'Tiếng Việt', code: 'VI' },
] as const;

export type LanguageId = (typeof SUPPORTED_LANGUAGES)[number]['id'];

export const DEFAULT_LANGUAGE: LanguageId = 'zh-TW';

const KNOWN_IDS = new Set<string>(SUPPORTED_LANGUAGES.map((lang) => lang.id));

export function parseLanguageList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      return value ? [value] : [];
    }
  }
  return [];
}

export function isSupportedLanguage(id: string): boolean {
  return KNOWN_IDS.has(id);
}

export function getPrimaryLanguage(
  value: unknown,
  fallback: string = DEFAULT_LANGUAGE
): string {
  const langs = parseLanguageList(value);
  const known = langs.find((id) => isSupportedLanguage(id));
  return known || fallback;
}

export function buildPreferredLanguages(
  primary: string,
  existing: string[] = []
): string[] {
  const next = [
    primary,
    ...existing.filter((id) => id !== primary && isSupportedLanguage(id)),
  ];
  if (primary !== 'en' && !next.includes('en')) next.push('en');
  return next;
}

export function isChineseLanguage(id: string | null | undefined): boolean {
  return id === 'zh-TW' || id === 'zh-CN' || id === 'zh';
}

export function languageNativeLabel(id: string): string {
  return SUPPORTED_LANGUAGES.find((lang) => lang.id === id)?.nativeLabel || id;
}

export function localizedScanName(scan: {
  product_name?: string | null;
  product_name_en?: string | null;
  product_name_zh?: string | null;
}, languageId: string): string {
  if (isChineseLanguage(languageId)) {
    return scan.product_name_zh || scan.product_name || scan.product_name_en || '';
  }
  return scan.product_name_en || scan.product_name || scan.product_name_zh || '';
}
