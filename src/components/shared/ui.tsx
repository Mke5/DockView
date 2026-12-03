import React from 'react';

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

// ─── Modal ────────────────────────────────────────────────────────────────────

export function Modal({ title, onClose, children, width = 480, footer }: { title: string; onClose: () => void; children: React.ReactNode; width?: number; footer?: React.ReactNode }) {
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

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-[13.5px] font-medium text-muted-foreground">{label}</Label>
      {children}
      {hint && <span className="text-[12px] text-muted-foreground">{hint}</span>}
      {error && <span className="text-[12px] text-destructive">{error}</span>}
    </div>
  );
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

export function Toggle({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border bg-muted/40 p-3" onClick={() => onChange(!value)}>
      <div>
        <div className="text-[14.5px] text-foreground">{label}</div>
        {hint && <div className="text-[12px] text-muted-foreground">{hint}</div>}
      </div>
      <Switch checked={value} onCheckedChange={onChange} />
    </div>
  );
}

// ─── StatusBadge ──────────────────────────────────────────────────────────────

const STATUS_COLOR: Record<string, string> = {
  running: 'bg-emerald-500/15 text-emerald-500',
  building: 'bg-blue-500/15 text-blue-500',
  stopped: 'bg-muted text-muted-foreground',
  exited: 'bg-muted text-muted-foreground',
  failed: 'bg-destructive/15 text-destructive',
  degraded: 'bg-amber-500/15 text-amber-500',
  partial: 'bg-amber-500/15 text-amber-500',
  checking: 'bg-blue-500/15 text-blue-500',
  created: 'bg-muted text-muted-foreground',
  paused: 'bg-amber-500/15 text-amber-500',
};

export function StatusBadge({ status }: { status: string }) {
  const pulse = status === 'running' || status === 'building' || status === 'checking';
  const color = STATUS_COLOR[status] ?? 'bg-muted text-muted-foreground';
  return (
    <Badge variant="secondary" className={`${color} gap-1.5`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${pulse ? 'animate-pulse' : ''}`} />
      {status}
    </Badge>
  );
}

// ─── Progress bar ─────────────────────────────────────────────────────────────

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  return <Progress value={value} className="flex-1" style={color ? { color } : undefined} />;
}

// ─── Dropdown primitives ──────────────────────────────────────────────────────

export function DropdownMenu({ right, children }: { right?: boolean; children: React.ReactNode }) {
  return <div className={`absolute z-50 min-w-[160px] rounded-md border border-border bg-popover p-1 shadow-md ${right ? 'right-0' : 'left-0'}`}>{children}</div>;
}

export function DropdownHeader({ children }: { children: React.ReactNode }) {
  return <div className="px-2 py-1.5 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</div>;
}

export function DropdownItem({ children, active, onClick, suffix }: { children: React.ReactNode; active?: boolean; onClick?: () => void; suffix?: React.ReactNode }) {
  return (
    <button className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[14px] transition-colors ${active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'}`} onClick={onClick}>
      <span className="flex-1">{children}</span>
      {suffix && <span className="ml-auto text-muted-foreground">{suffix}</span>}
    </button>
  );
}

// ─── Section header ───────────────────────────────────────────────────────────

export function ViewHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-2.5">
      <div className="flex-1">
        <div className="text-[15px] font-semibold text-foreground">{title}</div>
        {subtitle && <div className="text-[12.5px] text-muted-foreground">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

// ─── Detail KV row ────────────────────────────────────────────────────────────

export function KVRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <span className="font-mono text-[12px] text-muted-foreground">{label}</span>
      <span className="font-mono text-[13px] text-foreground">{value}</span>
    </>
  );
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="animate-spin">
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}
