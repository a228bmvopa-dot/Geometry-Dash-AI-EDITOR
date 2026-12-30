import type { ReactNode } from 'react';

export type NumberBoxTone = 'neutral' | 'accent' | 'success' | 'danger' | 'inverted';
export type NumberBoxSize = 'xs' | 'sm' | 'md' | 'lg';

interface NumberBoxProps {
  children: ReactNode;
  tone?: NumberBoxTone;
  size?: NumberBoxSize;
  className?: string;
  testId?: string;
}

const TONE_CLASSES: Record<NumberBoxTone, string> = {
  neutral: 'text-slate-900 dark:text-white/90',
  accent: 'text-slate-900 dark:text-white/90',
  success: 'text-slate-900 dark:text-white/90',
  danger: 'text-slate-900 dark:text-white/90',
  inverted: 'text-white',
};

const SIZE_CLASSES: Record<NumberBoxSize, string> = {
  xs: 'min-w-[0.75rem] text-[0.75rem] font-semibold',
  sm: 'min-w-[0.875rem] text-[0.8125rem] font-semibold',
  md: 'min-w-[1rem] text-[0.9375rem] font-semibold',
  lg: 'min-w-[1.5rem] text-2xl font-bold',
};

export function NumberBox({
  children,
  tone = 'neutral',
  size = 'sm',
  className = '',
  testId,
}: NumberBoxProps) {
  return (
    <span
      data-testid={testId}
      data-number-box="true"
      className={`font-digits inline-flex shrink-0 items-center justify-center leading-none tabular-nums tracking-tight ${TONE_CLASSES[tone]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {children}
    </span>
  );
}
