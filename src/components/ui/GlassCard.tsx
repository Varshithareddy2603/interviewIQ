import React from 'react';
import { cn } from '../../utils/cn';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
  glow?: boolean;
}

export function GlassCard({
  className,
  hover = false,
  glow = false,
  children,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={cn(
        'glass-card rounded-2xl',
        hover && 'glass-card-hover',
        glow && 'glow-border',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
