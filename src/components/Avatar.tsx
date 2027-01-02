import { getInitials } from '../lib/format';
import type { AvatarMonogramToken } from '../types';

const MONOGRAM_STYLES: Record<AvatarMonogramToken, string> = {
  'monogram:copper': 'bg-copper-soft text-copper border-copper/25',
  'monogram:sage': 'bg-sage-soft text-sage border-sage/25',
  'monogram:steel': 'bg-steel-soft text-steel border-steel/25',
  'monogram:coral': 'bg-coral-soft text-coral border-coral/25',
  'monogram:ink': 'bg-surface-elevated text-ink border-hairline-strong',
};

const PALETTE = [
  MONOGRAM_STYLES['monogram:copper'],
  MONOGRAM_STYLES['monogram:sage'],
  MONOGRAM_STYLES['monogram:steel'],
  MONOGRAM_STYLES['monogram:coral'],
  MONOGRAM_STYLES['monogram:ink'],
];

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % PALETTE.length;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function resolveMonogramStyle(src?: string | null): string | null {
  if (!src || !src.startsWith('monogram:')) return null;
  if (src in MONOGRAM_STYLES) {
    return MONOGRAM_STYLES[src as AvatarMonogramToken];
  }
  return MONOGRAM_STYLES['monogram:ink'];
}

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function Avatar({ name, src, size = 'md', className = '' }: AvatarProps) {
  const trimmedSrc = src?.trim() || null;
  const monogramStyle = resolveMonogramStyle(trimmedSrc);

  if (trimmedSrc && !monogramStyle) {
    return (
      <img
        src={trimmedSrc}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${SIZES[size]} rounded-full object-cover border border-hairline-strong shrink-0 ${className}`}
      />
    );
  }
  return (
    <div
      className={`${SIZES[size]} ${monogramStyle ?? colorFor(name)} rounded-full border font-mono-num font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
