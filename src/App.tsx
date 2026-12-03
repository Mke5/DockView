import React, { useCallback, useEffect, useMemo } from 'react';

import Titlebar from './components/layout/Titlebar';
import Sidebar from './components/layout/Sidebar';
import StatusBar from './components/layout/StatusBar';
import ContainersView from './components/views/ContainersView';
import ImagesView from './components/views/ImagesView';
import ComposeView from './components/views/ComposeView';
import RegistryView from './components/views/RegistryView';
import SettingsView from './components/views/SettingsView';
import {
  VolumesView,
  NetworksView,
  BuildsView,
  LogsView,
} from './components/views/OtherViews';
import TerminalView from './components/views/TerminalView';
import { useAppStore, useNotificationStore, useSettingsStore } from './store';
import { isTauri, errorMessage } from './backend/utils';
import { initDockerBridge, refreshAll } from './backend/bridge';
import {
  setAutostart,
  setMinimizeToTray,
  setTrayVisible,
} from './backend/settings';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import type { Shortcut } from './hooks/useKeyboardShortcuts';
import { TooltipProvider } from './components/ui/tooltip';
import { Toaster } from './components/ui/sonner';

const VIEW_ORDER = [
  'containers',
  'images',
  'volumes',
  'networks',
  'compose',
  'builds',
  'registry',
  'logs',
  'terminal',
  'settings',
] as const;

export default function App() {
  const { activeView, setEngineRunning, setActiveView } = useAppStore();
  const theme = useSettingsStore((s) => s.settings.theme);
  const startOnLogin = useSettingsStore((s) => s.settings.startOnLogin);
  const minimizeToTray = useSettingsStore((s) => s.settings.minimizeToTray);
  const showSystemTray = useSettingsStore((s) => s.settings.showSystemTray);
  const addNotification = useNotificationStore((s) => s.add);

  // ─── Theme ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const resolved =
        theme === 'system' ? (media.matches ? 'light' : 'dark') : theme;
      const root = document.documentElement;
      root.dataset.theme = resolved;
      root.classList.toggle('dark', resolved !== 'light');
      root.style.colorScheme = resolved === 'light' ? 'light' : 'dark';
    };
    apply();
    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme]);

  // ─── Native window / startup preferences ──────────────────────────────────
  useEffect(() => {
    void setAutostart(startOnLogin).catch((e) =>
      console.warn('[settings] autostart failed:', errorMessage(e))
    );
  }, [startOnLogin]);

  useEffect(() => {
    void setMinimizeToTray(minimizeToTray).catch((e) =>
      console.warn('[settings] minimize-to-tray failed:', errorMessage(e))
    );
  }, [minimizeToTray]);

  useEffect(() => {
    void setTrayVisible(showSystemTray).catch((e) =>
      console.warn('[settings] tray visibility failed:', errorMessage(e))
    );
  }, [showSystemTray]);

  // ─── Docker bridge ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isTauri()) return;
    void initDockerBridge().catch((e) => {
      setEngineRunning(false);
      addNotification('error', `Docker bridge failed: ${errorMessage(e)}`, {
        toast: true,
      });
    });
  }, [setEngineRunning, addNotification]);

  const shortcuts = useMemo<Shortcut[]>(() => {
    const navigation: Shortcut[] = VIEW_ORDER.slice(0, 9).map((view, i) => ({
      key: String(i + 1),
      ctrl: true,
      handler: () => setActiveView(view),
    }));
    return [
      {
        key: 'k',
        ctrl: true,
        handler: () => {
          const el = document.querySelector<HTMLInputElement>('[data-search]');
          el?.focus();
        },
      },
      {
        key: '/',
        ctrl: true,
        handler: () => {
          const idx = VIEW_ORDER.indexOf(
            activeView as (typeof VIEW_ORDER)[number]
          );
          const next = VIEW_ORDER[(idx + 1) % VIEW_ORDER.length];
          setActiveView(next);
        },
      },
      ...navigation,
      {
        key: ',',
        ctrl: true,
        handler: () => setActiveView('settings'),
      },
      {
        key: 'r',
        ctrl: true,
        handler: () => {
          void refreshAll();
        },
      },
    ];
  }, [activeView, setActiveView]);

  useKeyboardShortcuts(shortcuts);

  const renderView = useCallback(() => {
    const views: Record<string, React.ReactNode> = {
      containers: <ContainersView />,
      images: <ImagesView />,
      volumes: <VolumesView />,
      networks: <NetworksView />,
      compose: <ComposeView />,
      builds: <BuildsView />,
      registry: <RegistryView />,
      logs: <LogsView />,
      terminal: <TerminalView />,
      settings: <SettingsView />,
    };
    return views[activeView] ?? null;
  }, [activeView]);

  return (
    <TooltipProvider>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100vh',
          overflow: 'hidden',
        }}
      >
        <Titlebar />
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
          <Sidebar />
          <main
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              background: 'var(--bg1)',
            }}
          >
            <ErrorBoundary name={activeView} key={activeView}>
              {renderView()}
            </ErrorBoundary>
          </main>
        </div>
        <StatusBar />
      </div>
      <Toaster
        position="top-right"
        closeButton
        richColors
        theme={theme === 'light' ? 'light' : theme === 'system' ? 'system' : 'dark'}
      />
    </TooltipProvider>
  );
}
