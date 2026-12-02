import React from 'react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

// ─── Modal ────────────────────────────────────────────────────────────────────

export function Modal({
  title,
  onClose,
  children,
  width = 480,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent style={{ maxWidth: width }} className="bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[70vh] overflow-y-auto">{children}</div>
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

// ─── Field ────────────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Label className="field-label">{label}</Label>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && (
        <span className="field-hint" style={{ color: 'var(--red)' }}>
          {error}
        </span>
      )}
    </div>
  );
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

export function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="toggle-wrap" onClick={() => onChange(!value)}>
      <div>
        <div style={{ fontSize: 12.5, color: 'var(--text-0)' }}>{label}</div>
        {hint && <div className="field-hint">{hint}</div>}
      </div>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}

// ─── StatusBadge ──────────────────────────────────────────────────────────────

export function StatusBadge({ status }: { status: string }) {
  const pulse =
    status === 'running' || status === 'building' || status === 'checking';
  return (
    <Badge variant="secondary" className={`badge badge-${status}`}>
      <span className={`badge-dot ${pulse ? 'pulse' : ''}`} />
      {status}
    </Badge>
  );
}

// ─── Progress bar ─────────────────────────────────────────────────────────────

export function ProgressBar({
  value,
  color,
}: {
  value: number;
  color?: string;
}) {
  return <Progress value={value} className="flex-1" style={{ background: color }} />;
}

// ─── Dropdown primitives (kept as-is) ────────────────────────────────────────

export function DropdownMenu({
  right,
  children,
}: {
  right?: boolean;
  children: React.ReactNode;
}) {
  return <div className={`dropdown ${right ? 'right' : ''}`}>{children}</div>;
}

export function DropdownHeader({ children }: { children: React.ReactNode }) {
  return <div className="dropdown-header">{children}</div>;
}

export function DropdownItem({
  children,
  active,
  onClick,
  suffix,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  suffix?: React.ReactNode;
}) {
  return (
    <button
      className={`dropdown-item ${active ? 'active' : ''}`}
      onClick={onClick}
    >
      <span style={{ flex: 1 }}>{children}</span>
      {suffix && (
        <span style={{ color: 'var(--text-2)', marginLeft: 'auto' }}>
          {suffix}
        </span>
      )}
    </button>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

export function ViewHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className="section-header"
      style={{ borderBottom: '1px solid var(--border)' }}
    >
      <div style={{ flex: 1 }}>
        <div className="section-title">{title}</div>
        {subtitle && <div className="section-sub">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

// ─── Detail KV row ────────────────────────────────────────────────────────────

export function KVRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <>
      <span className="detail-k">{label}</span>
      <span className="detail-v">{value}</span>
    </>
  );
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      className="spin"
    >
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}