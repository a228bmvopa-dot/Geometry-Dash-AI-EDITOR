import {
  Bot,
  Brain,
  Cpu,
  Flame,
  Layers,
  Rocket,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  CUSTOM_AI_ICON_PRESETS,
  LOCAL_AI_SERVICE_MAP,
  type CustomAiEntry,
  type CustomAiIconPresetId,
  type LocalAiServiceId,
} from '../utils/customAi';

export type CustomAiIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<CustomAiIconSize, string> = {
  xs: 'h-4 w-4 rounded-[4px]',
  sm: 'h-5 w-5 rounded-[5px]',
  md: 'h-7 w-7 rounded-lg',
  lg: 'h-9 w-9 rounded-xl',
  xl: 'h-14 w-14 rounded-2xl',
};

const ICON_INNER_CLASSES: Record<CustomAiIconSize, string> = {
  xs: 'h-2.5 w-2.5',
  sm: 'h-3 w-3',
  md: 'h-4 w-4',
  lg: 'h-5 w-5',
  xl: 'h-7 w-7',
};

const PRESET_ICON_COMPONENT: Record<CustomAiIconPresetId, typeof Brain> = {
  brain: Brain,
  cpu: Cpu,
  bot: Bot,
  terminal: Terminal,
  flame: Flame,
  zap: Zap,
  rocket: Rocket,
  layers: Layers,
};

interface CustomAiIconProps {
  iconType: 'preset' | 'image';
  iconPreset?: CustomAiIconPresetId;
  iconImageDataUrl?: string;
  name?: string;
  size?: CustomAiIconSize;
  className?: string;
}

export function CustomAiIcon({
  iconType,
  iconPreset = 'brain',
  iconImageDataUrl,
  name = 'Своя нейросеть',
  size = 'md',
  className = '',
}: CustomAiIconProps) {
  const sizeCls = SIZE_CLASSES[size];
  const innerCls = ICON_INNER_CLASSES[size];

  if (iconType === 'image' && iconImageDataUrl) {
    return (
      <span
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-slate-900 ring-black/10 dark:ring-white/15 ${sizeCls} ${className}`}
      >
        <img
          src={iconImageDataUrl}
          alt={name}
          className="h-full w-full object-cover select-none"
          draggable={false}
        />
      </span>
    );
  }

  const presetMeta =
    CUSTOM_AI_ICON_PRESETS.find((p) => p.id === iconPreset) || CUSTOM_AI_ICON_PRESETS[0];
  const Icon = PRESET_ICON_COMPONENT[presetMeta.id];

  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br text-white shadow-xs ${presetMeta.gradientClass} ${sizeCls} ${className}`}
      aria-label={name}
    >
      <Icon className={innerCls} strokeWidth={2.1} />
    </span>
  );
}

export function CustomAiEntryIcon({
  ai,
  size = 'md',
  className = '',
}: {
  ai: Pick<CustomAiEntry, 'iconType' | 'iconPreset' | 'iconImageDataUrl' | 'name'>;
  size?: CustomAiIconSize;
  className?: string;
}) {
  return (
    <CustomAiIcon
      iconType={ai.iconType}
      iconPreset={ai.iconPreset}
      iconImageDataUrl={ai.iconImageDataUrl}
      name={ai.name}
      size={size}
      className={className}
    />
  );
}

export function LocalServiceIcon({
  serviceId,
  size = 'lg',
  className = '',
}: {
  serviceId: LocalAiServiceId;
  size?: CustomAiIconSize;
  className?: string;
}) {
  const meta = LOCAL_AI_SERVICE_MAP[serviceId];
  const sizeCls = SIZE_CLASSES[size];

  if (serviceId === 'ollama') {
    return (
      <span
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${meta.accentBg} text-white shadow-sm ring-white/10 ${sizeCls} ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 10V5.5a1.5 1.5 0 0 1 2.7-.9L12 6.5l1.3-1.9A1.5 1.5 0 0 1 16 5.5V10" />
          <path d="M7 10.5c0 4.5 1.8 8.5 5 8.5s5-4 5-8.5c0-1.6-.9-2.8-2.3-3.2L12 8l-2.7-.7C7.9 7.7 7 8.9 7 10.5Z" />
          <circle cx="10.2" cy="11.5" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="13.8" cy="11.5" r="0.8" fill="currentColor" stroke="none" />
          <path d="M10.7 14.5c.7.6 1.9.6 2.6 0" />
        </svg>
      </span>
    );
  }

  if (serviceId === 'lmstudio') {
    return (
      <span
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${meta.accentBg} text-white shadow-sm ring-white/15 ${sizeCls} ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <path d="M7 9h10" />
          <path d="M7 13h6" />
          <path d="M7 17h4" />
          <circle cx="16.5" cy="14.5" r="2" fill="currentColor" stroke="none" />
        </svg>
      </span>
    );
  }

  if (serviceId === 'llamacpp') {
    return (
      <span
        className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${meta.accentBg} text-white shadow-sm ring-white/15 ${sizeCls} ${className}`}
      >
        <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 17l5-5-5-5" />
          <path d="M12 19h8" />
          <path d="M14 7h6" />
          <path d="M17 4v6" />
        </svg>
      </span>
    );
  }

  // vllm
  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br ${meta.accentBg} text-white shadow-sm ring-white/15 ${sizeCls} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 6.5L10.5 18.5L19.5 5.5" />
        <path d="M13 5.5l6.5 0l-2 5.5" />
      </svg>
    </span>
  );
}
