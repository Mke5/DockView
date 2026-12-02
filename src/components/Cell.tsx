import React from 'react';
import { TableCell } from '@/components/ui/table';

export function Cell({
  style,
  children,
}: {
  first?: boolean;
  last?: boolean;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return <TableCell style={style}>{children}</TableCell>;
}