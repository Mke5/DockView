import React, { useEffect, useRef, useState } from 'react';
import { PlugZap, Save, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  useAppStore,
  useNotificationStore,
  useSettingsStore,
} from '../../store';
import {
  SettingsSection,
  ThemeOption,
  LoggingDriver,
} from '../../store/types';
import { Toggle, Field } from '../shared/ui';
import {
  dockerContext,
  dockerPing,
  dockerSystemInfo,
  setDockerHost,
  DockerContextInfo,
  SystemInfo,
} from '../../backend/docker';
import { errorMessage, isTauri } from '../../backend/utils';

const SECTIONS: { id: SettingsSection; label: string; hint: string }[] = [
  { id: 'general', label: 'General', hint: 'Theme, startup, notifications' },
  { id: 'engine', label: 'Engine', hint: 'Host and runtime defaults' },
  { id: 'resources', label: 'Resources', hint: 'Host CPU and memory' },
  { id: 'network', label: 'Network', hint: 'DNS for new containers' },
  { id: 'keybindings', label: 'Keybindings', hint: 'Keyboard shortcuts' },
  { id: 'about', label: 'About', hint: 'Build info and runtime' },
];

const THEME_LABELS: Record<ThemeOption, string> = {
  dark: 'Dark',
  darker: 'Darker',
  light: 'Light',
  system: 'Match system',
};

export default function SettingsView() {
  const {
    activeSection,
    settings,
    dirty,
    keybindings,
    setSection,
    updateSetting,
    resetSection,
    save,
  } = useSettingsStore();
  const { setEngineRunning } = useAppStore();
  const addNotification = useNotificationStore((s) => s.add);
  const appliedHostRef = useRef(settings.dockerHost);
  const [applyingHost, setApplyingHost] = useState(false);
  const [hostError, setHostError] = useState('');

  async function handleSave() {
    save();
    addNotification('success', 'Settings saved');
    if (!isTauri() || settings.dockerHost === appliedHostRef.current) return;
    setApplyingHost(true);
    setHostError('');
    try {
      await setDockerHost(settings.dockerHost);
      appliedHostRef.current = settings.dockerHost;
      const running = await dockerPing();
      setEngineRunning(running);
      addNotification(
        running ? 'success' : 'warn',
        running
          ? `Connected to ${settings.dockerHost}`
          : `Saved host, but ${settings.dockerHost} is not responding`
      );
    } catch (e) {
      const message = errorMessage(e);
      setHostError(message);
      addNotification('error', `Could not use Docker host: ${message}`);
    } finally {
      setApplyingHost(false);
    }
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar */}
      <div className="flex w-[240px] shrink-0 flex-col gap-0.5 overflow-hidden border-r border-border bg-card p-3">
        <div className="px-2 pb-4 pt-1">
          <div className="text-[17px] font-bold text-foreground">Settings</div>
          <div className="mt-1 font-mono text-[12.5px] text-muted-foreground">
            Configure runtime behavior
          </div>
        </div>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={`flex w-full items-center rounded-md px-3 py-2.5 text-left transition-colors hover:bg-muted ${
              activeSection === s.id ? 'bg-muted text-foreground' : 'text-muted-foreground'
            }`}
          >
            <div className="flex-1">
              <div className="text-[14.5px] font-medium">{s.label}</div>
              <div className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                {s.hint}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b border-border px-6 py-3">
          <Badge variant={dirty ? 'secondary' : 'default'}>
            {dirty ? 'Unsaved changes' : 'Saved'}
          </Badge>
          <div className="ml-auto flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => resetSection(activeSection)}
              disabled={activeSection === 'about' || activeSection === 'keybindings'}
            >
              <RotateCcw className="mr-1.5 h-4 w-4" /> Reset section
            </Button>
            <Button
              size="sm"
              onClick={() => void handleSave()}
              disabled={!dirty || applyingHost}
            >
              <Save className="mr-1.5 h-4 w-4" /> {applyingHost ? 'Applying…' : 'Save changes'}
            </Button>
          </div>
        </div>
        {hostError && (
          <div className="border-b border-border bg-destructive/10 px-6 py-2.5 text-[13.5px] text-destructive">
            Failed to connect to Docker host: {hostError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-8">
          {activeSection === 'general' && (
            <SettingsCard title="General" subtitle="Appearance, startup and notifications">
              <div className="mb-5 grid grid-cols-2 gap-4">
                <Field label="Theme" hint="Applies immediately">
                  <Select
                    value={settings.theme}
                    onValueChange={(v) => updateSetting('theme', v as ThemeOption)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(THEME_LABELS) as ThemeOption[]).map((t) => (
                        <SelectItem key={t} value={t}>
                          {THEME_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Toggle
                  label="Notifications"
                  hint="Show in-app toasts for Docker activity"
                  value={settings.notificationsEnabled}
                  onChange={(v) => updateSetting('notificationsEnabled', v)}
                />
                <Toggle
                  label="Start on login"
                  hint="Launch Dock when you sign in"
                  value={settings.startOnLogin}
                  onChange={(v) => updateSetting('startOnLogin', v)}
                />
                <Toggle
                  label="Minimize to tray"
                  hint="Keep running in the tray when the window closes"
                  value={settings.minimizeToTray}
                  onChange={(v) => updateSetting('minimizeToTray', v)}
                />
                <Toggle
                  label="Show tray icon"
                  hint="Hide the Dock icon from the system tray"
                  value={settings.showSystemTray}
                  onChange={(v) => {
                    updateSetting('showSystemTray', v);
                    if (!v && settings.minimizeToTray) {
                      updateSetting('minimizeToTray', false);
                    }
                  }}
                />
              </div>
            </SettingsCard>
          )}

          {activeSection === 'engine' && (
            <SettingsCard title="Engine" subtitle="Docker socket and defaults for new containers">
              <div className="mb-5 grid grid-cols-2 gap-4">
                <Field label="Docker host" hint="Applies on save — unix:// or tcp://">
                  <Input
                    className="font-mono"
                    value={settings.dockerHost}
                    onChange={(e) => updateSetting('dockerHost', e.target.value)}
                  />
                </Field>
                <div className="flex flex-col justify-end">
                  <Button
                    variant="outline"
                    className="w-fit"
                    onClick={() => {
                      void (async () => {
                        const ok = await dockerPing().catch(() => false);
                        setEngineRunning(ok);
                        addNotification(
                          ok ? 'success' : 'error',
                          ok
                            ? 'Docker engine is reachable'
                            : 'Docker engine did not respond'
                        );
                      })();
                    }}
                  >
                    <PlugZap className="mr-1.5 h-4 w-4" /> Test connection
                  </Button>
                </div>
              </div>
              <DockerContextInfoCard />
              <div className="mb-4 mt-5 text-[13.5px] font-medium text-foreground">
                Container defaults
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Logging driver">
                  <Select
                    value={settings.loggingDriver}
                    onValueChange={(v) => updateSetting('loggingDriver', v as LoggingDriver)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['json-file', 'local', 'syslog', 'none'].map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Log max size" hint="Docker size syntax, e.g. 10m">
                  <Input
                    className="font-mono"
                    value={settings.logMaxSize}
                    onChange={(e) => updateSetting('logMaxSize', e.target.value)}
                  />
                </Field>
                <Field label="Log max files">
                  <Input
                    type="number"
                    min={1}
                    value={settings.logMaxFiles}
                    onChange={(e) => updateSetting('logMaxFiles', +e.target.value)}
                  />
                </Field>
              </div>
            </SettingsCard>
          )}

          {activeSection === 'resources' && (
            <SettingsCard title="Resources" subtitle="Live resources reported by the Docker daemon">
              <HostResources />
            </SettingsCard>
          )}

          {activeSection === 'network' && (
            <SettingsCard title="Network" subtitle="DNS server used when running new containers">
              <Field label="DNS server" hint="Applied to containers run from this app">
                <Input
                  className="font-mono"
                  value={settings.dnsServer}
                  onChange={(e) => updateSetting('dnsServer', e.target.value)}
                />
              </Field>
            </SettingsCard>
          )}

          {activeSection === 'keybindings' && (
            <SettingsCard title="Keybindings" subtitle="Shortcuts available throughout the app">
              <div className="overflow-hidden rounded-md border border-border">
                <div className="grid grid-cols-[2fr_1fr_1fr] gap-0 border-b border-border bg-muted px-4 py-2.5">
                  {['Action', 'Category', 'Shortcut'].map((h) => (
                    <span key={h} className="font-mono text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {h}
                    </span>
                  ))}
                </div>
                {keybindings.map((kb) => (
                  <div
                    key={kb.id}
                    className="grid grid-cols-[2fr_1fr_1fr] items-center gap-0 border-b border-border px-4 py-2.5"
                  >
                    <span className="text-[14px] text-foreground">{kb.action}</span>
                    <span className="text-[13.5px] text-muted-foreground">{kb.category}</span>
                    <Badge variant="secondary" className="w-fit font-mono">
                      {kb.shortcut}
                    </Badge>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[12.5px] text-muted-foreground">
                Use <span className="font-mono">Ctrl</span> on Windows and Linux, or{' '}
                <span className="font-mono">⌘</span> on macOS.
              </p>
            </SettingsCard>
          )}

          {activeSection === 'about' && (
            <SettingsCard title="About Dock" subtitle="Build information and runtime">
              <div className="mb-5 text-[14.5px] leading-relaxed text-muted-foreground">
                Dock is a local-first Docker control surface built with Tauri and React. It provides a clear, fast interface for managing containers, images, volumes, networks, and Compose stacks.
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['Version', '0.1.0'],
                  ['Theme', THEME_LABELS[settings.theme]],
                  ['Docker host', settings.dockerHost],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md border border-border bg-muted p-4">
                    <div className="mb-1 font-mono text-[12px] text-muted-foreground">{k}</div>
                    <div className="font-mono text-[14px] font-medium text-foreground">{v}</div>
                  </div>
                ))}
                <RuntimeContextCard />
              </div>
            </SettingsCard>
          )}
        </div>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1 << 30) return `${(bytes / (1 << 30)).toFixed(1)} GB`;
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(0)} MB`;
  return `${bytes} B`;
}

function HostResources() {
  const [info, setInfo] = useState<SystemInfo | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    dockerSystemInfo()
      .then(setInfo)
      .catch(() => {});
  }, []);

  if (!isTauri()) {
    return <div className="text-[14px] text-muted-foreground">Live host resources are available in the native app.</div>;
  }
  if (!info) {
    return <div className="text-[14px] text-muted-foreground">Fetching host resources…</div>;
  }

  const rows: [string, string][] = [
    ['CPU cores', String(info.cpuCount)],
    ['Total memory', formatBytes(info.totalMemory)],
    ['Containers running', String(info.containersRunning)],
    ['Containers stopped', String(info.containersStopped)],
    ['Containers paused', String(info.containersPaused)],
    ['Images', String(info.imagesCount)],
    ['Kernel', info.kernelVersion],
    ['Storage driver', info.storageDriver],
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {rows.map(([k, v]) => (
        <div key={k} className="rounded-md border border-border bg-muted p-4">
          <div className="mb-1 font-mono text-[12px] text-muted-foreground">{k}</div>
          <div className="font-mono text-[14px] font-medium text-foreground">{v || '—'}</div>
        </div>
      ))}
    </div>
  );
}

function DockerContextInfoCard() {
  const dockerContextName = useAppStore((s) => s.dockerContext);
  const [info, setInfo] = useState<DockerContextInfo | null>(null);

  useEffect(() => {
    if (!isTauri()) return;
    dockerContext()
      .then(setInfo)
      .catch(() => {});
  }, []);

  const current = info?.currentContext ?? dockerContextName;

  return (
    <div className="rounded-md border border-border bg-muted p-4">
      <div className="mb-1 font-mono text-[12px] text-muted-foreground">
        Active Docker context
      </div>
      <div className="font-mono text-[14px] font-medium text-foreground">
        {isTauri() ? current || 'default' : 'Available in the native app'}
      </div>
      {isTauri() && info && info.contexts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {info.contexts.map((ctx) => (
            <Badge key={ctx} variant={ctx === current ? 'default' : 'secondary'} className="font-mono">
              {ctx}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function RuntimeContextCard() {
  const dockerContextName = useAppStore((s) => s.dockerContext);
  return (
    <div className="rounded-md border border-border bg-muted p-4">
      <div className="mb-1 font-mono text-[12px] text-muted-foreground">
        Runtime context
      </div>
      <div className="font-mono text-[14px] font-medium text-foreground">
        {dockerContextName}
      </div>
    </div>
  );
}

function SettingsCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-8 max-w-3xl">
      <div className="mb-4">
        <div className="text-[17px] font-semibold text-foreground">{title}</div>
        {subtitle && <div className="mt-1 text-[13.5px] text-muted-foreground">{subtitle}</div>}
      </div>
      <Card>
        <CardContent className="p-5">{children}</CardContent>
      </Card>
    </div>
  );
}
