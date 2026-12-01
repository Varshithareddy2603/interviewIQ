import { cn } from '../../utils/cn';

export function ScoreRing({
  score,
  size = 76,
  label,
  className,
}: {
  score: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 85 ? '#22C55E' : clamped >= 70 ? '#22D3EE' : clamped >= 55 ? '#F59E0B' : '#EF4444';

  return (
    <div className={cn('inline-flex flex-col items-center gap-1', className)}>
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <span className="absolute text-base font-bold text-[#F8FAFC]">{clamped}</span>
      </div>
      {label && <span className="text-xs font-medium text-[#94A3B8]">{label}</span>}
    </div>
  );
}
