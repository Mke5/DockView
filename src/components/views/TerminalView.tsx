import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useContainerStore, useTerminalStore, useAppStore } from '../../store';
import { TerminalTab } from '../../store/types';
import { ViewHeader } from '../shared/ui';
import {
  execSessionStart,
  execSessionWrite,
  execSessionResize,
  execSessionStop,
  onExecOutput,
} from '../../backend/docker';
import { isTauri } from '../../backend/utils';

const TAB_COLORS = ['#e5e5e5', '#d4d4d4', '#c4c4c4', '#b8b8b8', '#a3a3a3', '#9a9a9a', '#8a8a8a'];

const STORAGE_KEY = 'dock:terminal-history';

function loadPersisted(): TerminalTab[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as TerminalTab[];
  } catch {
    return [];
  }
}

function savePersisted(tabs: TerminalTab[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
  } catch {
    /* storage unavailable — ignore */
  }
}

export default function TerminalView() {
  const terminalContainer = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const sessionMapRef = useRef<Map<string, string>>(new Map());
  const unlistenRef = useRef<(() => void) | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [containerId, setContainerId] = useState('');
  const [shell, setShell] = useState('/bin/sh');
  const [persistedTabs, setPersistedTabs] = useState<TerminalTab[]>(() =>
    loadPersisted()
  );
  const [showHistory, setShowHistory] = useState(false);

  const { containers } = useContainerStore();
  const terminalTargetContainerId = useAppStore(
    (s) => s.terminalTargetContainerId
  );
  const setTerminalTargetContainerId = useAppStore(
    (s) => s.setTerminalTargetContainerId
  );
  const {
    tabs,
    activeTabId,
    addTab,
    restoreTab,
    closeTab,
    setActiveTab,
    setTabConnected,
    pushLine,
    fontSize,
    setFontSize,
  } = useTerminalStore();

  useEffect(() => {
    if (terminalTargetContainerId) {
      setContainerId(terminalTargetContainerId);
      setTerminalTargetContainerId(null);
    }
  }, [terminalTargetContainerId, setTerminalTargetContainerId]);

  const running = useMemo(
    () => containers.filter((c) => c.status === 'running'),
    [containers]
  );

  useEffect(() => {
    savePersisted(tabs.filter((t) => t.history.length > 0));
  }, [tabs]);

  const activeSessionId = activeTabId
    ? (sessionMapRef.current.get(activeTabId) ?? null)
    : null;

  const activeSessionIdRef = useRef<string | null>(null);
  activeSessionIdRef.current = activeSessionId;

  useEffect(() => {
    if (!terminalContainer.current || termRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize,
      fontFamily: 'IBM Plex Mono, monospace',
      theme: {
        background: '#0e0e10',
        foreground: '#f2f2f4',
        cursor: '#e5e5e5',
        selectionBackground: '#ffffff22',
        black: '#1c1c1f',
        red: '#a3a3a3',
        green: '#d4d4d4',
        yellow: '#b8b8b8',
        blue: '#e5e5e5',
        magenta: '#c4c4c4',
        cyan: '#e5e5e5',
        white: '#a8a8b3',
        brightBlack: '#2e2e34',
        brightRed: '#a3a3a3',
        brightGreen: '#d4d4d4',
        brightYellow: '#b8b8b8',
        brightBlue: '#e5e5e5',
        brightMagenta: '#c4c4c4',
        brightCyan: '#e5e5e5',
        brightWhite: '#f2f2f4',
      },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(terminalContainer.current);
    fit.fit();

    term.onData((data) => {
      const sid = activeSessionIdRef.current;
      if (sid) execSessionWrite(sid, data).catch(() => {});
    });

    term.onResize(({ cols, rows }) => {
      const sid = activeSessionIdRef.current;
      if (sid && isTauri()) {
        execSessionResize(sid, cols, rows).catch(() => {});
      }
    });

    const onWindowResize = () => {
      fitAddonRef.current?.fit();
    };
    window.addEventListener('resize', onWindowResize);

    termRef.current = term;
    fitAddonRef.current = fit;

    return () => {
      window.removeEventListener('resize', onWindowResize);
      term.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.fontSize = fontSize;
    }
    fitAddonRef.current?.fit();
  }, [fontSize]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    const tab = useTerminalStore
      .getState()
      .tabs.find((t) => t.id === activeTabId);
    if (!tab) return;
    term.clear();
    for (const line of tab.history) {
      const prefix =
        line.type === 'input'
          ? '\r\n\x1b[32m$\x1b[0m '
          : line.type === 'error'
            ? '\r\n\x1b[31m'
            : line.type === 'system'
              ? '\r\n\x1b[33m'
              : '\r\n';
      const suffix =
        line.type === 'error' || line.type === 'system' ? '\x1b[0m' : '';
      term.writeln(prefix + line.content + suffix);
    }
  }, [activeTabId]);

  async function handleConnect(targetId?: string, targetShell?: string) {
    const cid = targetId ?? containerId;
    const sh = targetShell ?? shell;
    if (!cid || !isTauri() || connecting) return;
    setConnecting(true);

    try {
      const sid = await execSessionStart(cid, sh);
      const container = running.find((c) => c.id === cid);
      const label = container?.name ?? cid.slice(0, 12);

      addTab({
        label,
        target: 'container',
        targetId: cid,
        targetName: label,
        shell: sh,
        cwd: '/',
        user: 'root',
        connected: true,
      });

      const state = useTerminalStore.getState();
      const tab = state.tabs[state.tabs.length - 1];
      sessionMapRef.current.set(tab.id, sid);

      const unsub = await onExecOutput((chunk) => {
        if (chunk.sessionId === sid) {
          termRef.current?.write(chunk.data.replace(/\n/g, '\r\n'));
          state.pushLine(tab.id, { type: 'output', content: chunk.data });
        }
      });
      unlistenRef.current = unsub;

      const dims = fitAddonRef.current?.proposeDimensions();
      if (dims) {
        execSessionResize(sid, dims.cols, dims.rows).catch(() => {});
      }

      pushLine(tab.id, { type: 'system', content: `Connected via ${sh}` });
      termRef.current?.writeln('\r\n\x1b[32mConnected\x1b[0m via ' + sh);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      termRef.current?.writeln('\r\n\x1b[31mError:\x1b[0m ' + msg);
    } finally {
      setConnecting(false);
    }
  }

  const handleDisconnect = useCallback(async () => {
    if (!activeTabId) return;
    const sid = sessionMapRef.current.get(activeTabId);
    if (sid) {
      sessionMapRef.current.delete(activeTabId);
      try {
        await execSessionStop(sid);
      } catch {
        /* already gone — ignore */
      }
    }
    setTabConnected(activeTabId, false);
    pushLine(activeTabId, { type: 'system', content: 'Disconnected' });
    termRef.current?.writeln('\r\n\x1b[33mDisconnected\x1b[0m');
    unlistenRef.current?.();
    unlistenRef.current = null;
  }, [activeTabId, pushLine, setTabConnected]);

  function handleCloseTab(id: string) {
    const sid = sessionMapRef.current.get(id);
    if (sid) {
      sessionMapRef.current.delete(id);
      execSessionStop(sid).catch(() => {});
    }
    closeTab(id);
  }

  function handleReplay(tab: TerminalTab) {
    setPersistedTabs((prev) => prev.filter((t) => t.id !== tab.id));
    restoreTab(tab);
    setShowHistory(false);
  }

  function handleDeletePersisted(id: string) {
    setPersistedTabs((prev) => prev.filter((t) => t.id !== id));
  }

  useEffect(() => {
    return () => {
      unlistenRef.current?.();
    };
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Terminal" subtitle="Execute commands inside containers" />

      {tabs.length > 0 && (
        <div className="flex items-center gap-1 border-b border-border bg-muted px-2 pt-1">
          {tabs.map((tab, i) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex items-center gap-1.5 rounded-t-md border-l border-r border-t border-border px-3 py-1 text-[13px] ${
                tab.id === activeTabId ? 'bg-background text-foreground' : 'text-muted-foreground'
              }`}
              style={{ borderTopColor: TAB_COLORS[i % TAB_COLORS.length], borderTopWidth: 2 }}
            >
              <span className="flex-1">{tab.label}</span>
              {tab.connected && (
                <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
              )}
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseTab(tab.id);
                }}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
              >
                ×
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
        <Select value={containerId} onValueChange={setContainerId} disabled={connecting}>
          <SelectTrigger className="w-[220px]">
            <SelectValue placeholder="Select a running container…" />
          </SelectTrigger>
          <SelectContent>
            {running.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name} ({c.image?.split('/').pop()?.split(':')[0] ?? c.id.slice(0, 12)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input className="w-[110px] font-mono" value={shell} onChange={(e) => setShell(e.target.value)} placeholder="/bin/sh" disabled={connecting} />
        <Select value={String(fontSize)} onValueChange={(v) => setFontSize(Number(v))}>
          <SelectTrigger className="w-[60px] font-mono">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[10, 11, 12, 13, 14, 15, 16, 18, 20].map((s) => (
              <SelectItem key={s} value={String(s)}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!isTauri() && (
          <span className="ml-2 text-[13px] text-muted-foreground">Terminal requires native app</span>
        )}
        <div className="ml-auto flex gap-2">
          {persistedTabs.length > 0 && (
            <Button variant="outline" size="sm" onClick={() => setShowHistory(!showHistory)}>
              History ({persistedTabs.length})
            </Button>
          )}
          {activeSessionId ? (
            <Button variant="destructive" size="sm" onClick={() => void handleDisconnect()}>
              Disconnect
            </Button>
          ) : activeTab && !activeTab.connected ? (
            <Button size="sm" onClick={() => void handleConnect(activeTab.targetId, activeTab.shell)}>
              Reconnect
            </Button>
          ) : (
            <Button size="sm" onClick={() => void handleConnect()} disabled={!containerId || connecting || !isTauri()}>
              {connecting ? 'Connecting…' : 'Connect'}
            </Button>
          )}
        </div>
      </div>

      <div ref={terminalContainer} className="flex-1 overflow-hidden p-1" />

      {showHistory && persistedTabs.length > 0 && (
        <div className="max-h-[200px] shrink-0 overflow-y-auto border-t border-border bg-muted">
          <div className="px-3 py-1.5 text-[12px] font-semibold uppercase text-muted-foreground">
            Previous Sessions
          </div>
          {persistedTabs.map((tab) => (
            <div key={tab.id} className="flex items-center gap-2 px-3 py-1.5 text-[14px]">
              <span className="flex-1">
                {tab.label} — {tab.history.length} lines
              </span>
              <Button size="sm" variant="outline" onClick={() => handleReplay(tab)}>
                Replay
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleDeletePersisted(tab.id)}>
                Delete
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}