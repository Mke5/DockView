import React from 'react';
import { Button as ShadButton } from '@/components/ui/button';

export function Button({
  variant = 'primary',
  className = '',
  onClick,
  disabled,
  children,
}: {
  variant?: 'primary' | 'secondary';
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <ShadButton
      variant={variant === 'primary' ? 'default' : 'secondary'}
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </ShadButton>
  );
}