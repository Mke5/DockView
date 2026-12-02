import React from 'react';
import { Button as ShadButton } from '@/components/ui/button';

export function RowBtn({
  title,
  danger,
  disabled,
  onClick,
  children,
}: {
  title: string;
  danger?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <ShadButton
      variant="ghost"
      size="icon"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={danger ? 'text-destructive' : ''}
    >
      {children}
    </ShadButton>
  );
}