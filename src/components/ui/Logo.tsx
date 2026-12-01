import { BrainCircuit } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn';

export function Logo({
  to = '/',
  compact = false,
  className,
}: {
  to?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 group', className)}>
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] via-[#6366F1] to-[#3B82F6] shadow-lg shadow-purple-500/30 ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-105">
        <BrainCircuit className="h-5 w-5 text-white" />
      </span>
      {!compact && (
        <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-[#F8FAFC]">
          Interview<span className="text-[#22D3EE]">IQ</span>
        </span>
      )}
    </Link>
  );
}
