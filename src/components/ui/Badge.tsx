import React from 'react';
import { cn } from '../../utils/cn';

type BadgeVariant = 'default' | 'purple' | 'blue' | 'cyan' | 'success' | 'warning' | 'error' | 'neutral';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-white/8 text-[#F8FAFC] border-white/15',
  purple: 'bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/35',
  blue: 'bg-[#3B82F6]/15 text-[#93C5FD] border-[#3B82F6]/35',
  cyan: 'bg-[#22D3EE]/15 text-[#67E8F9] border-[#22D3EE]/35',
  success: 'bg-[#22C55E]/15 text-[#86EFAC] border-[#22C55E]/35',
  warning: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/35',
  error: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/35',
  neutral: 'bg-slate-800/80 text-[#94A3B8] border-slate-700/80',
};

export function Badge({
  variant = 'default',
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide',
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
