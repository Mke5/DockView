import React from 'react';
import { Badge as ShadBadge } from '@/components/ui/badge';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'gray' | 'brand';

interface BadgeProps {
  children?: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, dot, className }) => {
  return (
    <ShadBadge variant="secondary" className={className}>
      {dot && <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </ShadBadge>
  );
};