import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Bell, CheckCheck, Search, Settings, X } from 'lucide-react';
import { useAppStore, useNotificationStore } from '../../store';
import { onDockerEvent } from '../../backend/docker';
import { isTauri } from '../../backend/utils';
import type { AppNotification } from '../../store/notificationStore';

function formatRelative(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function viewForEvent(eventType: string): AppNotification['view'] {
  switch (eventType) {
    case 'container':
      return 'containers';
    case 'image':
      return 'images';
    case 'volume':
      return 'volumes';
    case 'network':
      return 'networks';
    default:
      return undefined;
  }
}

function notificationForEvent(event: {
  eventType: string;
  action: string;
  actorName: string;
}): { type: AppNotification['type']; text: string } | null {
  const { eventType, action, actorName } = event;
  const name = actorName || 'unknown';

  if (eventType === 'container') {
    switch (action) {
      case 'start':
        return { type: 'success', text: `Container "${name}" started` };
      case 'die':
        return { type: 'error', text: `Container "${name}" stopped` };
      case 'kill':
        return { type: 'warn', text: `Container "${name}" killed` };
      case 'stop':
        return { type: 'warn', text: `Container "${name}" stopped` };
      case 'pause':
        return { type: 'warn', text: `Container "${name}" paused` };
      case 'unpause':
        return { type: 'success', text: `Container "${name}" unpaused` };
      case 'restart':
        return { type: 'warn', text: `Container "${name}" restarted` };
      case 'create':
        return { type: 'info', text: `Container "${name}" created` };
      case 'destroy':
        return { type: 'warn', text: `Container "${name}" removed` };
      case 'rename':
        return { type: 'info', text: `Container renamed to "${name}"` };
    }
  } else if (eventType === 'image') {
    switch (action) {
      case 'pull':
        return { type: 'success', text: `Pulled image "${name}"` };
      case 'delete':
        return { type: 'info', text: `Deleted image "${name}"` };
      case 'tag':
        return { type: 'info', text: `Tagged image "${name}"` };
      case 'untag':
        return { type: 'info', text: `Untagged image "${name}"` };
      case 'prune':
        return { type: 'warn', text: 'Pruned unused images' };
    }
  } else if (eventType === 'volume') {
    switch (action) {
      case 'create':
        return { type: 'info', text: `Created volume "${name}"` };
      case 'destroy':
        return { type: 'warn', text: `Removed volume "${name}"` };
    }
  } else if (eventType === 'network') {
    switch (action) {
      case 'create':
        return { type: 'info', text: `Created network "${name}"` };
      case 'destroy':
        return { type: 'warn', text: `Removed network "${name}"` };
    }
  }
  return null;
}

export default function Titlebar() {
  const { engineRunning, searchQuery, setSearchQuery, setActiveView } =
    useAppStore();
  const { notifications, add, remove, clearAll, markRead, markAllRead } =
    useNotificationStore();
  const [showNotifs, setShowNotifs] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!isTauri()) return;
    let unlisten: (() => void) | null = null;
    void onDockerEvent((event) => {
      const n = notificationForEvent(event);
      if (n) add(n.type, n.text, { view: viewForEvent(event.eventType) });
    }).then((u) => {
      unlisten = u;
    });
    return () => {
      unlisten?.();
    };
  }, [add]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node))
        setShowNotifs(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const NOTIF_COLOR: Record<string, string> = {
    warn: 'var(--amber)',
    error: 'var(--red)',
    info: 'var(--blue)',
    success: 'var(--green)',
  };

  return (
    <div
      style={
        {
          height: 'var(--topbar-h)',
          background: 'var(--bg1)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          flexShrink: 0,
          WebkitAppRegion: 'drag',
        } as React.CSSProperties
      }
    >
      {/* Logo */}
      <div
        style={
          {
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '0 16px',
            height: '100%',
            borderRight: '1px solid var(--border)',
            WebkitAppRegion: 'no-drag',
            flexShrink: 0,
          } as React.CSSProperties
        }
      >
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 6,
            background: 'var(--blue)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth={2.5}
          >
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 7V5a2 2 0 00-4 0v2" />
            <line x1="12" y1="12" x2="12" y2="16" />
            <line x1="10" y1="14" x2="14" y2="14" />
          </svg>
        </div>
        <div>
          <div
            className="mono"
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--text-0)',
              letterSpacing: '0.05em',
            }}
          >
            dock
          </div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>
            v0.1.0
          </div>
        </div>
      </div>

      {/* Search */}
      <div
        style={
          {
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            padding: '0 20px',
            maxWidth: 440,
            margin: '0 auto',
            WebkitAppRegion: 'no-drag',
          } as React.CSSProperties
        }
      >
        <div className="flex h-9 w-full items-center gap-2.5 rounded-md border border-border bg-muted px-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            data-search
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search containers, images…"
            className="mono flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          {searchQuery ? (
            <Button size="icon-xs" variant="ghost" onClick={() => setSearchQuery('')}>
              <X className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11.5px] text-muted-foreground">Ctrl+K</span>
          )}
        </div>
      </div>

      {/* Right controls */}
      <div
        style={
          {
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '0 12px',
            marginLeft: 'auto',
            WebkitAppRegion: 'no-drag',
          } as React.CSSProperties
        }
      >
        {/* Engine status */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 4,
            background: engineRunning ? 'var(--green-dim)' : 'var(--red-dim)',
            border: `1px solid ${engineRunning ? 'rgba(61,214,140,0.2)' : 'rgba(242,95,92,0.2)'}`,
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: engineRunning ? 'var(--green)' : 'var(--red)',
              boxShadow: engineRunning ? '0 0 6px var(--green)' : 'none',
            }}
          />
          <span
            className="mono"
            style={{
              fontSize: 12.5,
              color: engineRunning ? 'var(--green)' : 'var(--red)',
              fontWeight: 500,
            }}
          >
            {engineRunning ? 'running' : 'stopped'}
          </span>
        </div>

        {/* Notifications */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <Button
            size="icon-sm"
            variant="ghost"
            style={{ position: 'relative' }}
            onClick={() => setShowNotifs((v) => !v)}
            aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ''}`}
          >
            <Bell size={18} />
            {unread > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -3,
                  right: -3,
                  minWidth: 16,
                  height: 16,
                  padding: '0 4px',
                  borderRadius: 8,
                  background: 'var(--red)',
                  color: '#fff',
                  fontSize: 10.5,
                  lineHeight: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                }}
              >
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Button>
          {showNotifs && (
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 6px)',
                right: 0,
                width: 360,
                background: 'var(--bg3)',
                border: '1px solid var(--border-hi)',
                borderRadius: 8,
                boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
                zIndex: 200,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border)',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: 'var(--text-0)',
                  }}
                >
                  Notifications
                  {unread > 0 && (
                    <span
                      className="mono"
                      style={{
                        marginLeft: 8,
                        fontSize: 12,
                        color: 'var(--text-2)',
                      }}
                    >
                      {unread} new
                    </span>
                  )}
                </span>
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                  {unread > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Mark all as read"
                      onClick={markAllRead}
                    >
                      <CheckCheck size={15} /> Mark read
                    </Button>
                  )}
                  {notifications.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Clear all notifications"
                      onClick={clearAll}
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
              {notifications.length === 0 ? (
                <div
                  style={{
                    padding: '32px 16px',
                    textAlign: 'center',
                    color: 'var(--text-2)',
                    fontSize: 13.5,
                    lineHeight: 1.6,
                  }}
                >
                  No notifications yet.
                  <br />
                  Container, image and network activity will show up here.
                </div>
              ) : (
                <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    role="button"
                    tabIndex={0}
                    title={n.view ? `Open ${n.view}` : undefined}
                    onClick={() => {
                      markRead(n.id);
                      if (n.view) {
                        setActiveView(n.view);
                        setShowNotifs(false);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        markRead(n.id);
                        if (n.view) {
                          setActiveView(n.view);
                          setShowNotifs(false);
                        }
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                      cursor: n.view ? 'pointer' : 'default',
                      background: n.read ? 'transparent' : 'var(--bg2)',
                    }}
                  >
                    <div
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: n.read
                          ? 'var(--bg5)'
                          : NOTIF_COLOR[n.type],
                        marginTop: 6,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          lineHeight: 1.45,
                          color: n.read ? 'var(--text-2)' : 'var(--text-1)',
                        }}
                      >
                        {n.text}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: 12,
                          color: 'var(--text-2)',
                          marginTop: 4,
                        }}
                      >
                        {formatRelative(n.ts)}
                        {n.view && !n.read ? ` · click to view ${n.view}` : ''}
                      </div>
                    </div>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      title="Dismiss"
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(n.id);
                      }}
                    >
                      <X size={14} />
                    </Button>
                  </div>
                ))}
                </div>
              )}
            </div>
          )}
        </div>

        <Button size="icon-sm" variant="ghost" onClick={() => setActiveView('settings')}>
          <Settings size={16} />
        </Button>
      </div>
    </div>
  );
}
