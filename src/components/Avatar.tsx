import { getInitials } from '../lib/format';

const PALETTE = [
  'bg-copper-soft text-copper border-copper/25',
  'bg-sage-soft text-sage border-sage/25',
  'bg-steel-soft text-steel border-steel/25',
  'bg-coral-soft text-coral border-coral/25',
  'bg-surface-elevated text-ink border-hairline-strong',
];

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % PALETTE.length;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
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
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${SIZES[size]} rounded-full object-cover border border-hairline-strong shrink-0 ${className}`}
      />
    );
  }
  return (
    <div
      className={`${SIZES[size]} ${colorFor(name)} rounded-full border font-mono-num font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
