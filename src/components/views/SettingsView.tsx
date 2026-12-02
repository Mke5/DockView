import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Save, RotateCcw } from 'lucide-react';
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
import { useAppStore, useSettingsStore } from '../../store';
import {
  SettingsSection,
  ThemeOption,
  UpdateChannel,
  LoggingDriver,
} from '../../store/types';
import { Toggle, Field } from '../shared/ui';
import {
  dockerPing,
  dockerSystemInfo,
  setDockerHost,
  SystemInfo,
} from '../../backend/docker';
import { isTauri } from '../../backend/utils';
import {
  checkForUpdates,
  installUpdate,
  UpdateInfo,
} from '../../backend/updater';

const SECTIONS: { id: SettingsSection; label: string; hint: string }[] = [
  { id: 'general', label: 'General', hint: 'Theme, startup, updates' },
  { id: 'engine', label: 'Engine', hint: 'Host and runtime defaults' },
  { id: 'resources', label: 'Resources', hint: 'Host CPU and memory' },
  { id: 'network', label: 'Network', hint: 'DNS for new containers' },
  { id: 'keybindings', label: 'Keybindings', hint: 'Keyboard shortcuts' },
  { id: 'about', label: 'About', hint: 'Build info and release channel' },
];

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
  const appliedHostRef = useRef(settings.dockerHost);
  const [applyingHost, setApplyingHost] = useState(false);
  const [hostError, setHostError] = useState('');

  async function handleSave() {
    save();
    if (!isTauri() || settings.dockerHost === appliedHostRef.current) return;
    setApplyingHost(true);
    setHostError('');
    try {
      await setDockerHost(settings.dockerHost);
      appliedHostRef.current = settings.dockerHost;
      setEngineRunning(await dockerPing());
    } catch (e) {
      setHostError(e instanceof Error ? e.message : String(e));
    } finally {
      setApplyingHost(false);
    }
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Sidebar */}
      <div className="flex w-[200px] shrink-0 flex-col gap-0 overflow-hidden border-r border-border bg-card p-2">
        <div className="px-2 pb-3 pt-0.5">
          <div className="text-[15px] font-bold text-foreground">Settings</div>
          <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            Configure runtime behavior
          </div>
        </div>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => setSection(s.id)}
            className={`flex w-full items-center rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted ${
              activeSection === s.id ? 'bg-muted text-foreground' : 'text-muted-foreground'
            }`}
          >
            <div className="flex-1">
              <div className="text-[12.5px] font-medium">{s.label}</div>
              <div className="mt-0.5 font-mono text-[9.5px] text-muted-foreground">
                {s.hint}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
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
              <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset section
            </Button>
            <Button
              size="sm"
              onClick={() => void handleSave()}
              disabled={!dirty || applyingHost}
            >
              <Save className="mr-1 h-3.5 w-3.5" /> {applyingHost ? 'Applying…' : 'Save changes'}
            </Button>
          </div>
        </div>
        {hostError && (
          <div className="border-b border-border bg-destructive/10 px-6 py-2 text-[11px] text-destructive">
            Failed to connect to Docker host: {hostError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {activeSection === 'general' && (
            <SettingsCard title="General" subtitle="Appearance, startup and update preferences">
              <div className="mb-4 grid grid-cols-2 gap-3">
                <Field label="Theme">
                  <Select
                    value={settings.theme}
                    onValueChange={(v) => updateSetting('theme', v as ThemeOption)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['dark', 'darker', 'light', 'system'].map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Update channel">
                  <Select
                    value={settings.updateChannel}
                    onValueChange={(v) => updateSetting('updateChannel', v as UpdateChannel)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {['stable', 'beta', 'nightly'].map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Language">
                  <Input
                    value={settings.language}
                    onChange={(e) => updateSetting('language', e.target.value)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Toggle label="Start on login" value={settings.startOnLogin} onChange={(v) => updateSetting('startOnLogin', v)} />
                <Toggle label="Minimize to tray" value={settings.minimizeToTray} onChange={(v) => updateSetting('minimizeToTray', v)} />
                <Toggle label="Show system tray icon" value={settings.showSystemTray} onChange={(v) => updateSetting('showSystemTray', v)} />
                <Toggle label="Auto-check updates" value={settings.checkUpdatesAuto} onChange={(v) => updateSetting('checkUpdatesAuto', v)} />
                <Toggle label="Telemetry" value={settings.telemetry} onChange={(v) => updateSetting('telemetry', v)} />
                <Toggle label="Crash reports" value={settings.crashReports} onChange={(v) => updateSetting('crashReports', v)} />
              </div>
            </SettingsCard>
          )}

          {activeSection === 'engine' && (
            <SettingsCard title="Engine" subtitle="Docker socket, TLS and logging configuration">
              <div className="mb-4 grid grid-cols-2 gap-3">
                <Field label="Docker host" hint="Applies on save — unix:// or tcp://">
                  <Input
                    className="font-mono"
                    value={settings.dockerHost}
                    onChange={(e) => updateSetting('dockerHost', e.target.value)}
                  />
                </Field>
                <Field label="Context name">
                  <Input
                    className="font-mono"
                    value={settings.contextName}
                    onChange={(e) => updateSetting('contextName', e.target.value)}
                  />
                </Field>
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
                <Field label="Log max size">
                  <Input
                    className="font-mono"
                    value={settings.logMaxSize}
                    onChange={(e) => updateSetting('logMaxSize', e.target.value)}
                  />
                </Field>
                <Field label="Log max files">
                  <Input
                    type="number"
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
            <SettingsCard title="Keybindings" subtitle="Keyboard shortcut configuration">
              <div className="overflow-hidden rounded-md border border-border">
                <div className="grid grid-cols-[2fr_1fr_1fr] gap-0 border-b border-border bg-muted px-3 py-1.5">
                  {['Action', 'Category', 'Shortcut'].map((h) => (
                    <span key={h} className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {h}
                    </span>
                  ))}
                </div>
                {keybindings.map((kb) => (
                  <div
                    key={kb.id}
                    className="grid grid-cols-[2fr_1fr_1fr] items-center gap-0 border-b border-border px-3 py-2"
                  >
                    <span className="text-[12.5px] text-foreground">{kb.action}</span>
                    <span className="text-[12px] text-muted-foreground">{kb.category}</span>
                    <Badge variant="secondary" className="font-mono">
                      {kb.shortcut}
                    </Badge>
                  </div>
                ))}
              </div>
            </SettingsCard>
          )}

          {activeSection === 'about' && (
            <SettingsCard title="About Dock" subtitle="Build information and release channel">
              <div className="mb-4 text-[13px] leading-relaxed text-muted-foreground">
                Dock is a local-first Docker control surface built with Tauri and React. It provides a clear, fast interface for managing containers, images, volumes, networks, and Compose stacks.
              </div>
              <div className="mb-4 grid grid-cols-2 gap-2">
                {[
                  ['Version', '0.1.0'],
                  ['Update channel', settings.updateChannel],
                  ['Theme', settings.theme],
                  ['Runtime context', settings.contextName],
                  ['Docker host', settings.dockerHost],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md border border-border bg-muted p-3">
                    <div className="mb-0.5 font-mono text-[10px] text-muted-foreground">{k}</div>
                    <div className="font-mono text-[12.5px] font-medium text-foreground">{v}</div>
                  </div>
                ))}
              </div>
              <UpdateSection />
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
    return <div className="text-[12px] text-muted-foreground">Live host resources are available in the native app.</div>;
  }
  if (!info) {
    return <div className="text-[12px] text-muted-foreground">Fetching host resources…</div>;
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
    <div className="grid grid-cols-2 gap-2">
      {rows.map(([k, v]) => (
        <div key={k} className="rounded-md border border-border bg-muted p-3">
          <div className="mb-0.5 font-mono text-[10px] text-muted-foreground">{k}</div>
          <div className="font-mono text-[12.5px] font-medium text-foreground">{v || '—'}</div>
        </div>
      ))}
    </div>
  );
}

function UpdateSection() {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);

  const handleCheck = useCallback(async () => {
    setChecking(true);
    const info = await checkForUpdates();
    setUpdateInfo(info);
    setChecking(false);
  }, []);

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => void handleCheck()} disabled={checking}>
          <RefreshCw className={`mr-1 h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking…' : 'Check for Updates'}
        </Button>
        {updateInfo?.available && (
          <Button size="sm" onClick={() => void installUpdate()}>
            Update to v{updateInfo.version}
          </Button>
        )}
      </div>
      {updateInfo && (
        <div className={`text-[12px] ${updateInfo.available ? 'text-foreground' : 'text-muted-foreground'}`}>
          {updateInfo.available ? `Update v${updateInfo.version} available` : 'You are on the latest version'}
        </div>
      )}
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
    <div className="mb-6">
      <div className="mb-3">
        <div className="text-[14px] font-semibold text-foreground">{title}</div>
        {subtitle && <div className="mt-0.5 text-[12px] text-muted-foreground">{subtitle}</div>}
      </div>
      <Card>
        <CardContent className="p-4">{children}</CardContent>
      </Card>
    </div>
  );
}