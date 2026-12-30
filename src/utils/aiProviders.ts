import deepseekIcon from '../assets/ai-icons/deepseek.png';
import geminiIcon from '../assets/ai-icons/gemini.png';
import claudeIcon from '../assets/ai-icons/claude.png';
import chatgptIcon from '../assets/ai-icons/chatgpt.png';

export type AiProviderId = 'deepseek' | 'gemini' | 'claude' | 'chatgpt';

export type AnimationLevel = 'none' | 'medium' | 'high';

export interface AiProviderConfig {
  id: AiProviderId;
  name: string;
  shortLabel: string;
  url: string;
  tagline: string;
  accentBg: string;
  accentText: string;
  badgeText: string;
  iconSrc: string;
}

export const AI_PROVIDERS: AiProviderConfig[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortLabel: 'DeepSeek',
    url: 'https://chat.deepseek.com/',
    tagline: 'DeepThink, код и учебные разборы',
    accentBg: 'bg-[#4d6bfe]',
    accentText: 'text-[#8ea2ff]',
    badgeText: 'DS',
    iconSrc: deepseekIcon,
  },
  {
    id: 'gemini',
    name: 'Gemini',
    shortLabel: 'Gemini',
    url: 'https://gemini.google.com/',
    tagline: 'Быстрые ответы и анализ документов',
    accentBg: 'bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-500',
    accentText: 'text-indigo-300',
    badgeText: 'G',
    iconSrc: geminiIcon,
  },
  {
    id: 'claude',
    name: 'Claude',
    shortLabel: 'Claude',
    url: 'https://claude.ai/',
    tagline: 'Конспекты, эссе и объяснение сложных тем',
    accentBg: 'bg-[#d97757]',
    accentText: 'text-[#f0a58b]',
    badgeText: 'C',
    iconSrc: claudeIcon,
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    shortLabel: 'ChatGPT',
    url: 'https://chatgpt.com/',
    tagline: 'Универсальный помощник и задачи',
    accentBg: 'bg-[#10a37f]',
    accentText: 'text-[#63d4b8]',
    badgeText: 'GP',
    iconSrc: chatgptIcon,
  },
];

export const AI_PROVIDER_MAP: Record<AiProviderId, AiProviderConfig> = {
  deepseek: AI_PROVIDERS[0],
  gemini: AI_PROVIDERS[1],
  claude: AI_PROVIDERS[2],
  chatgpt: AI_PROVIDERS[3],
};

export function isAiProviderId(value: unknown): value is AiProviderId {
  return value === 'deepseek' || value === 'gemini' || value === 'claude' || value === 'chatgpt';
}

export function getAiProvider(id: unknown): AiProviderConfig {
  return isAiProviderId(id) ? AI_PROVIDER_MAP[id] : AI_PROVIDER_MAP.deepseek;
}

export const STORAGE_KEY_AI_PROVIDER = 'dnevnik_dz_ai_provider_v1';
export const STORAGE_KEY_ANIMATION_LEVEL = 'dnevnik_dz_animation_level_v1';
export const STORAGE_KEY_ANIMATION_SPEED = 'dnevnik_dz_animation_speed_v1';

export function normalizeAnimationSpeed(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) {
    return 1;
  }
  return Math.max(0.05, num);
}

export function normalizeAnimationLevel(value: unknown): AnimationLevel {
  if (value === 'none' || value === 'medium' || value === 'high') {
    return value;
  }
  if (value === false || value === 'off') {
    return 'none';
  }
  if (value === true || value === 'on') {
    return 'medium';
  }
  return 'medium';
}

export const ANIMATION_LEVEL_OPTIONS: Array<{
  id: AnimationLevel;
  label: string;
  description: string;
}> = [
  {
    id: 'none',
    label: 'Нет',
    description: 'Анимации полностью отключены для мгновенного отклика.',
  },
  {
    id: 'medium',
    label: 'Средне',
    description: 'Плавные базовые переходы кнопок, ползунков и окон.',
  },
  {
    id: 'high',
    label: 'Высоко',
    description: 'Выразительные пружинные анимации, отскоки и плавные акценты.',
  },
];
