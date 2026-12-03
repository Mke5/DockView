import React from 'react';
export { Modal } from './shared/ui';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

// ─── ModalField ───────────────────────────────────────────────────────────────

export function ModalField({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-[13px] font-medium">{label}</Label>
        {description && (
          <span className="text-[11px] font-mono text-muted-foreground">
            {description}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

// ─── ModalInput ───────────────────────────────────────────────────────────────

export function ModalInput({
  value,
  onChange,
  placeholder,
  mono,
  autoFocus,
  error,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  autoFocus?: boolean;
  error?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <Input
      className={mono ? 'font-mono' : ''}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoFocus={autoFocus}
      aria-invalid={error}
      style={style}
    />
  );
}

// ─── ModalToggleRow ───────────────────────────────────────────────────────────

export function ModalToggleRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      className="flex items-center justify-between rounded-md border border-border bg-muted/40 p-3 cursor-pointer"
      onClick={() => onChange(!value)}
    >
      <div>
        <div className="text-[14.5px] text-foreground">{label}</div>
        {description && (
          <div className="text-[12px] text-muted-foreground font-mono">
            {description}
          </div>
        )}
      </div>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}