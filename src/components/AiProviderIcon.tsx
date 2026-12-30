import { useId } from 'react';
import { getAiProvider, type AiProviderId } from '../utils/aiProviders';

export type AiIconSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AiProviderIconProps {
  providerId: AiProviderId;
  size?: AiIconSize;
  className?: string;
}

const SIZE_CLASSES: Record<AiIconSize, string> = {
  xs: 'h-4 w-4 rounded-[4px]',
  sm: 'h-5 w-5 rounded-[5px]',
  md: 'h-7 w-7 rounded-lg',
  lg: 'h-8 w-8 rounded-lg',
  xl: 'h-16 w-16 rounded-2xl',
};

function GeminiStarSvg() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `gemini-star-${uid}`;
  const redId = `gemini-red-${uid}`;
  const yellowId = `gemini-yellow-${uid}`;
  const greenId = `gemini-green-${uid}`;

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[78%] w-[78%]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#3186ff" />
          <stop offset="100%" stopColor="#4285f4" />
        </linearGradient>
        <radialGradient id={redId} cx="50%" cy="10%" r="60%">
          <stop offset="0%" stopColor="#ea4335" stopOpacity="1" />
          <stop offset="100%" stopColor="#ea4335" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={yellowId} cx="10%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#fbbc04" stopOpacity="1" />
          <stop offset="100%" stopColor="#fbbc04" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={greenId} cx="50%" cy="90%" r="55%">
          <stop offset="0%" stopColor="#34a853" stopOpacity="1" />
          <stop offset="100%" stopColor="#34a853" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M12 1.5C12.3 7.3 16.7 11.7 22.5 12C16.7 12.3 12.3 16.7 12 22.5C11.7 16.7 7.3 12.3 1.5 12C7.3 11.7 11.7 7.3 12 1.5Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M12 1.5C12.3 7.3 16.7 11.7 22.5 12C16.7 12.3 12.3 16.7 12 22.5C11.7 16.7 7.3 12.3 1.5 12C7.3 11.7 11.7 7.3 12 1.5Z"
        fill={`url(#${redId})`}
      />
      <path
        d="M12 1.5C12.3 7.3 16.7 11.7 22.5 12C16.7 12.3 12.3 16.7 12 22.5C11.7 16.7 7.3 12.3 1.5 12C7.3 11.7 11.7 7.3 12 1.5Z"
        fill={`url(#${yellowId})`}
      />
      <path
        d="M12 1.5C12.3 7.3 16.7 11.7 22.5 12C16.7 12.3 12.3 16.7 12 22.5C11.7 16.7 7.3 12.3 1.5 12C7.3 11.7 11.7 7.3 12 1.5Z"
        fill={`url(#${greenId})`}
      />
    </svg>
  );
}

/**
 * Cleanly cropped and framed icons for all 4 AI providers:
 * - DeepSeek: tightly zooms into the blue whale mark without excessive white margin
 * - Gemini: crisp borderless 4-color star SVG (removes the blurry grey circle from the tiny screenshot)
 * - Claude: full-bleed terracotta square with zero white borders/corners
 * - ChatGPT: evenly padded square framing of the black knot logo
 */
export function AiProviderIcon({
  providerId,
  size = 'md',
  className = '',
}: AiProviderIconProps) {
  const provider = getAiProvider(providerId);
  const sizeCls = SIZE_CLASSES[size];

  if (providerId === 'claude') {
    return (
      <span
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#d07252] ${sizeCls} ${className}`}
      >
        <img
          src={provider.iconSrc}
          alt={provider.name}
          className="h-full w-full scale-[1.15] translate-x-[2.5%] translate-y-[2.5%] object-cover select-none"
          draggable={false}
        />
      </span>
    );
  }

  if (providerId === 'gemini') {
    return (
      <span
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-white dark:ring-white/15 ${sizeCls} ${className}`}
      >
        <GeminiStarSvg />
      </span>
    );
  }

  if (providerId === 'deepseek') {
    return (
      <span
        className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[#f7f7f8] dark:ring-white/15 ${sizeCls} ${className}`}
      >
        <img
          src={provider.iconSrc}
          alt={provider.name}
          className="h-full w-full scale-[1.42] translate-y-[2%] object-contain select-none"
          draggable={false}
        />
      </span>
    );
  }

  // chatgpt
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-white dark:ring-white/15 ${sizeCls} ${className}`}
    >
      <img
        src={provider.iconSrc}
        alt={provider.name}
        className="h-[82%] w-[82%] object-contain select-none"
        draggable={false}
      />
    </span>
  );
}
