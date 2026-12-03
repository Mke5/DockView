import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  DownloadCloud,
  FileText,
  Grid,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Container,
  ContainerStatus,
  useAppStore,
  useContainerStore,
  useNotificationStore,
  useSettingsStore,
} from '../../store';
import {
  ContainerGroupKey,
  ContainerSortKey,
} from '../../store/containerStore';
import { useResizeXRight } from '../shared/useResize';
import {
  Modal,
  Field,
  ViewHeader,
  StatusBadge,
  KVRow,
  Spinner,
} from '../shared/ui';
import {
  startContainer,
  stopContainer,
  pauseContainer,
  unpauseContainer,
  killContainer,
  removeContainer,
  runContainer,
  pullImageStream,
} from '../../backend/docker';
import { refreshContainers } from '../../backend/bridge';
import { isTauri } from '../../backend/utils';
import { useStatsHistory } from '../../hooks/useStatsHistory';
import StatsCharts from '../shared/StatsCharts';

type FilterTab = 'all' | ContainerStatus;
const FILTERS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'stopped', label: 'Stopped' },
  { id: 'paused', label: 'Paused' },
  { id: 'exited', label: 'Exited' },
];
const SORTS: { key: ContainerSortKey; label: string }[] = [
  { key: 'name', label: 'Name' },
  { key: 'status', label: 'Status' },
  { key: 'cpu', label: 'CPU' },
  { key: 'memory', label: 'Memory' },
  { key: 'created', label: 'Created' },
  { key: 'uptime', label: 'Uptime' },
];
const GROUPS: { key: ContainerGroupKey; label: string }[] = [
  { key: 'none', label: 'None' },
  { key: 'status', label: 'By status' },
  { key: 'image', label: 'By image' },
  { key: 'created', label: 'By date' },
];
const STATUS_ORDER: Record<ContainerStatus, number> = {
  running: 0,
  paused: 1,
  stopped: 2,
  exited: 3,
};

function sortContainers(list: Container[], key: ContainerSortKey, dir: 'asc' | 'desc') {
  return [...list].sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case 'name':
        cmp = a.name.localeCompare(b.name);
        break;
      case 'status':
        cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        break;
      case 'cpu':
        cmp = a.cpu - b.cpu;
        break;
      case 'memory':
        cmp = parseInt(a.memory) - parseInt(b.memory);
        break;
      case 'created':
        cmp = a.created.localeCompare(b.created);
        break;
      case 'uptime':
        cmp = a.uptime.localeCompare(b.uptime);
        break;
    }
    return dir === 'asc' ? cmp : -cmp;
  });
}

function groupContainers(list: Container[], key: ContainerGroupKey) {
  if (key === 'none') return [{ label: '', items: list }];
  const map = new Map<string, Container[]>();
  list.forEach((c) => {
    const label =
      key === 'status'
        ? c.status.charAt(0).toUpperCase() + c.status.slice(1)
        : key === 'image'
          ? c.image.split(':')[0]
          : key === 'created'
            ? c.created
            : '';
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(c);
  });
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}

export default function ContainersView() {
  const {
    containers,
    selectedId,
    filter,
    sortKey,
    sortDir,
    groupKey,
    selectContainer,
    setFilter,
    setSort,
    setGroupKey,
    removeContainer: removeFromStore,
    updateContainerStatus,
    addContainer,
  } = useContainerStore();
  const { searchQuery } = useAppStore();
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setTerminalTargetContainerId = useAppStore((s) => s.setTerminalTargetContainerId);
  const setLogsTargetContainerId = useAppStore((s) => s.setLogsTargetContainerId);

  const [showRunModal, setShowRunModal] = useState(false);
  const [showPullModal, setShowPullModal] = useState(false);
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [showGroupMenu, setShowGroupMenu] = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const { getStats } = useStatsHistory();

  const groupRef = useRef<HTMLDivElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const detailPanel = useResizeXRight(320, 260, 560);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setShowSortMenu(false);
      if (groupRef.current && !groupRef.current.contains(e.target as Node)) setShowGroupMenu(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  async function handleRefresh() {
    if (!isTauri()) return;
    setRefreshing(true);
    try {
      await refreshContainers();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleToggle(c: Container) {
    const notify = useNotificationStore.getState().add;
    if (!isTauri()) {
      const next = c.status === 'running' ? 'stopped' : 'running';
      updateContainerStatus(c.id, next);
      notify(next === 'running' ? 'success' : 'info', `${next === 'running' ? 'Started' : 'Stopped'} container "${c.name}"`, { view: 'containers' });
      return;
    }
    setActionLoading((p) => ({ ...p, [c.id]: 'toggle' }));
    try {
      if (c.status === 'running') {
        await stopContainer(c.id);
        updateContainerStatus(c.id, 'stopped');
      } else if (c.status === 'paused') {
        await unpauseContainer(c.id);
        updateContainerStatus(c.id, 'running');
      } else {
        await startContainer(c.id);
        updateContainerStatus(c.id, 'running');
      }
    } catch (e) {
      notify('error', `Could not update container "${c.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'containers' });
    } finally {
      setActionLoading((p) => {
        const n = { ...p };
        delete n[c.id];
        return n;
      });
    }
  }

  async function handlePause(c: Container) {
    if (!isTauri()) return;
    const notify = useNotificationStore.getState().add;
    setActionLoading((p) => ({ ...p, [c.id]: 'pause' }));
    try {
      if (c.status === 'paused') {
        await unpauseContainer(c.id);
        updateContainerStatus(c.id, 'running');
      } else {
        await pauseContainer(c.id);
        updateContainerStatus(c.id, 'paused');
      }
    } catch (e) {
      notify('error', `Could not pause/unpause "${c.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'containers' });
    } finally {
      setActionLoading((p) => {
        const n = { ...p };
        delete n[c.id];
        return n;
      });
    }
  }

  async function handleKill(c: Container) {
    if (!confirm(`Kill container "${c.name}"? This will send SIGKILL.`)) return;
    if (isTauri()) {
      try {
        await killContainer(c.id);
        updateContainerStatus(c.id, 'stopped');
      } catch (e) {
        useNotificationStore.getState().add('error', `Could not kill "${c.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'containers' });
      }
    }
  }

  async function handleRemove(c: Container) {
    if (!confirm(`Remove container "${c.name}"?`)) return;
    if (isTauri()) {
      try {
        await removeContainer(c.id, true);
      } catch (e) {
        useNotificationStore.getState().add('error', `Could not remove "${c.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'containers' });
        return;
      }
    }
    removeFromStore(c.id);
    if (selectedId === c.id) selectContainer(null);
    useNotificationStore.getState().add('info', `Removed container "${c.name}"`, { view: 'containers' });
  }

  const filtered = containers.filter((c) => {
    const matchFilter = filter === 'all' || c.status === filter;
    const matchSearch =
      !searchQuery ||
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.image.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });
  const sorted = sortContainers(filtered, sortKey, sortDir);
  const groups = groupContainers(sorted, groupKey);
  const selected = containers.find((c) => c.id === selectedId) ?? null;
  const running = containers.filter((c) => c.status === 'running').length;

  const COLS = [
    { label: 'Name / Image', key: 'name' as ContainerSortKey, w: '30%' },
    { label: 'Status', key: 'status' as ContainerSortKey, w: '10%' },
    { label: 'Ports', key: null as ContainerSortKey | null, w: '14%' },
    { label: 'CPU', key: 'cpu' as ContainerSortKey, w: '10%' },
    { label: 'Memory', key: 'memory' as ContainerSortKey, w: '10%' },
    { label: 'Uptime', key: 'uptime' as ContainerSortKey, w: '10%' },
    { label: '', key: null as ContainerSortKey | null, w: '130px' },
  ];

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Containers" subtitle={`${containers.length} total · ${running} running`} />

      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowRunModal(true)}>
          <Plus className="mr-1 h-4 w-4" /> Run
        </Button>
        <Button size="sm" variant="outline" onClick={() => setShowPullModal(true)}>
          <DownloadCloud className="mr-1 h-4 w-4" /> Pull image
        </Button>
        <Button size="sm" variant="outline" onClick={() => void handleRefresh()} disabled={refreshing}>
          <RefreshCw className={`mr-1 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'ghost'} onClick={() => setFilter(f.id)}>
            {f.label}
          </Button>
        ))}
        <div className="ml-auto flex gap-2">
          <div ref={groupRef} className="relative">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setShowGroupMenu((v) => !v);
                setShowSortMenu(false);
              }}
              className={groupKey !== 'none' ? 'border-foreground/30 bg-muted text-foreground' : ''}
            >
              <Grid className="mr-1 h-4 w-4" /> Group
            </Button>
            {showGroupMenu && (
              <div className="absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-md border border-border bg-popover p-1 shadow-md">
                <div className="px-2 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Group by</div>
                {GROUPS.map((g) => (
                  <button
                    key={g.key}
                    onClick={() => {
                      setGroupKey(g.key);
                      setShowGroupMenu(false);
                    }}
                    className={`flex w-full items-center rounded-sm px-2 py-1.5 text-sm ${groupKey === g.key ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div ref={sortRef} className="relative">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setShowSortMenu((v) => !v);
                setShowGroupMenu(false);
              }}
              className={sortKey !== 'name' ? 'border-foreground/30 bg-muted text-foreground' : ''}
            >
              {sortDir === 'asc' ? <ArrowUp className="mr-1 h-4 w-4" /> : <ArrowDown className="mr-1 h-4 w-4" />} Sort
            </Button>
            {showSortMenu && (
              <div className="absolute right-0 top-full z-50 mt-1 min-w-[160px] rounded-md border border-border bg-popover p-1 shadow-md">
                <div className="px-2 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Sort by</div>
                {SORTS.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => setSort(s.key)}
                    className={`flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-sm ${sortKey === s.key ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}
                  >
                    <span>{s.label}</span>
                    {sortKey === s.key && (sortDir === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {COLS.map((col, i) => (
                  <TableHead key={i} style={{ width: col.w }} className={col.key ? 'cursor-pointer select-none' : ''} onClick={() => col.key && setSort(col.key)}>
                    <div className="flex items-center gap-1">
                      {col.label}
                      {col.key && sortKey === col.key && (sortDir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />)}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((group, gi) => (
                <React.Fragment key={gi}>
                  {groupKey !== 'none' && (
                    <TableRow>
                      <TableCell colSpan={COLS.length} className="bg-muted/40 py-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</span>
                          <Badge variant="secondary" className="font-mono text-[11.5px]">{group.items.length}</Badge>
                          <div className="h-px flex-1 bg-border" />
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                  {group.items.map((c) => {
                    const isSelected = selectedId === c.id;
                    const loading = actionLoading[c.id];
                    return (
                      <TableRow key={c.id} className={isSelected ? 'bg-muted' : ''} onClick={() => selectContainer(isSelected ? null : c.id)}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
                              style={{
                                background: c.status === 'running' ? 'var(--green-dim)' : c.status === 'paused' ? 'var(--amber-dim)' : 'var(--muted)',
                              }}
                            >
                              {c.status === 'running' ? <Play className="h-4 w-4 text-foreground" /> : c.status === 'paused' ? <Pause className="h-4 w-4 text-foreground" /> : <Square className="h-4 w-4 text-muted-foreground" />}
                            </div>
                            <div>
                              <div className="font-mono text-[14px] font-medium text-foreground">{c.name}</div>
                              <div className="font-mono text-[12px] text-muted-foreground">{c.image}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={c.status} />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {c.ports.length > 0 ? (
                              c.ports.slice(0, 2).map((p) => (
                                <Badge key={p} variant="secondary" className="font-mono text-[12px]">{p}</Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {c.ports.length > 2 && <Badge variant="secondary" className="font-mono text-[12px]">+{c.ports.length - 2}</Badge>}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <div className="h-[3px] w-9 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${c.cpu}%`,
                                  background: c.cpu > 60 ? 'var(--destructive)' : c.cpu > 30 ? 'var(--muted-foreground)' : 'var(--foreground)',
                                }}
                              />
                            </div>
                            <span className="font-mono text-[13px]">{c.cpu}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-[13px]">{c.memory}</span>
                        </TableCell>
                        <TableCell>
                          <span className="font-mono text-[13px] text-muted-foreground">{c.uptime}</span>
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1">
                            <Button size="icon-sm" variant="ghost" title="Logs" onClick={() => { setLogsTargetContainerId(c.id); setActiveView('logs'); }}>
                              <FileText className="h-4 w-4" />
                            </Button>
                            <Button size="icon-sm" variant="ghost" title="Terminal" onClick={() => { setTerminalTargetContainerId(c.id); setActiveView('terminal'); }}>
                              <Terminal className="h-4 w-4" />
                            </Button>
                            <Button size="icon-sm" variant="ghost" title={c.status === 'running' ? 'Stop' : 'Start'} onClick={() => void handleToggle(c)} disabled={!!loading}>
                              {loading === 'toggle' ? <Spinner size={15} /> : c.status === 'running' ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                            </Button>
                            {c.status === 'running' && (
                              <Button size="icon-sm" variant="ghost" title="Pause" onClick={() => void handlePause(c)}>
                                {loading === 'pause' ? <Spinner size={15} /> : <Pause className="h-4 w-4" />}
                              </Button>
                            )}
                            {c.status === 'running' && (
                              <Button size="icon-sm" variant="ghost" className="text-destructive" title="Kill" onClick={() => void handleKill(c)}>
                                <X className="h-4 w-4" />
                              </Button>
                            )}
                            <Button size="icon-sm" variant="ghost" className="text-destructive" title="Remove" onClick={() => void handleRemove(c)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </React.Fragment>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS.length} className="text-center text-muted-foreground">
                    No containers match the filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {selected && (
          <>
            <div ref={detailPanel.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detailPanel.onMouseDown} />
            <div style={{ width: detailPanel.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <div className="font-mono text-[14.5px] font-semibold text-foreground">{selected.name}</div>
                  <div className="mt-0.5 font-mono text-[12px] text-muted-foreground">{selected.shortId}</div>
                </div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectContainer(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <StatusBadge status={selected.status} />
                <div className="mt-3.5">
                  <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Details</div>
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13.5px]">
                    <KVRow label="Image" value={selected.image} />
                    <KVRow label="ID" value={selected.shortId} />
                    <KVRow label="Created" value={selected.created} />
                    <KVRow label="Uptime" value={selected.uptime} />
                    <KVRow label="CPU" value={`${selected.cpu}%`} />
                    <KVRow label="Memory" value={selected.memory} />
                    <KVRow label="Ports" value={selected.ports.join(', ') || '—'} />
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                  <div className="mb-1 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Actions</div>
                  <Button className="w-full justify-center" variant="outline" onClick={() => void handleToggle(selected)}>
                    {selected.status === 'running' ? <><Square className="mr-1.5 h-4 w-4" /> Stop</> : <><Play className="mr-1.5 h-4 w-4" /> Start</>}
                  </Button>
                  {selected.status === 'running' && (
                    <Button className="w-full justify-center" variant="outline" onClick={() => void handlePause(selected)}>
                      <Pause className="mr-1.5 h-4 w-4" /> Pause
                    </Button>
                  )}
                  {selected.status === 'running' && (
                    <Button className="w-full justify-center" variant="destructive" onClick={() => void handleKill(selected)}>
                      <X className="mr-1.5 h-4 w-4" /> Kill
                    </Button>
                  )}
                  <Button className="w-full justify-center" variant="destructive" onClick={() => void handleRemove(selected)}>
                    <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                  </Button>
                </div>
                {selected.status === 'running' && <StatsCharts stats={getStats(selected.id)} />}
              </div>
            </div>
          </>
        )}
      </div>

      {showRunModal && <RunContainerModal onClose={() => setShowRunModal(false)} onRun={addContainer} />}
      {showPullModal && <PullImageModal onClose={() => setShowPullModal(false)} />}
    </div>
  );
}

function RunContainerModal({ onClose, onRun }: { onClose: () => void; onRun: (c: Container) => void }) {
  const [image, setImage] = useState('');
  const [name, setName] = useState('');
  const [bindIp, setBindIp] = useState('0.0.0.0');
  const [ports, setPorts] = useState('');
  const [envVars, setEnvVars] = useState('');
  const [cmd, setCmd] = useState('');
  const [detach, setDetach] = useState(true);
  const [autoRemove, setAutoRemove] = useState(false);
  const [restart, setRestart] = useState<'no' | 'always' | 'on-failure' | 'unless-stopped'>('no');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  async function handleRun() {
    if (!image.trim()) {
      setError('Image name is required.');
      return;
    }
    const notify = useNotificationStore.getState().add;
    setRunning(true);
    try {
      if (isTauri()) {
        const portMappings = ports.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
          const [host, container] = p.split(':');
          return { hostPort: host, containerPort: container || host, protocol: 'tcp' };
        });
        const envList = envVars.split('\n').map((e) => e.trim()).filter(Boolean);
        const id = await runContainer({
          image: image.trim(),
          name: name.trim() || undefined,
          ports: portMappings,
          env: envList,
          cmd: cmd.trim() ? cmd.trim().split(' ') : [],
          volumes: [],
          detach,
          autoRemove,
          restartPolicy: restart,
          labels: {},
          hostIp: bindIp.trim() || '0.0.0.0',
          dns: useSettingsStore.getState().settings.dnsServer ? [useSettingsStore.getState().settings.dnsServer] : undefined,
          logging: {
            driver: useSettingsStore.getState().settings.loggingDriver,
            maxSize: useSettingsStore.getState().settings.logMaxSize,
            maxFile: useSettingsStore.getState().settings.logMaxFiles,
          },
        });
        onRun({
          id,
          shortId: id.slice(0, 12),
          name: name.trim() || image.split(':')[0].split('/').pop() || image,
          image: image.trim(),
          status: 'running',
          ports: ports.split(',').map((p) => p.trim()).filter(Boolean),
          cpu: 0,
          memory: '0 MB',
          uptime: 'just now',
          created: new Date().toISOString().slice(0, 10),
        });
      } else {
        onRun({
          id: crypto.randomUUID(),
          shortId: crypto.randomUUID().slice(0, 8),
          name: name.trim() || `${image.split(':')[0].split('/').pop()}-${Math.floor(Math.random() * 1000)}`,
          image: image.trim(),
          status: 'running',
          ports: ports.split(',').map((p) => p.trim()).filter(Boolean),
          cpu: 0,
          memory: '0 MB',
          uptime: 'just now',
          created: new Date().toISOString().slice(0, 10),
        });
      }
      notify('success', `Started container "${name.trim() || image.trim()}"`, {
        view: 'containers',
      });
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      notify('error', `Could not run ${image.trim()}: ${message}`, {
        view: 'containers',
      });
      setRunning(false);
    }
  }

  const preview = [
    'docker run',
    detach && '-d',
    autoRemove && '--rm',
    restart !== 'no' && `--restart ${restart}`,
    name.trim() && `--name ${name.trim()}`,
    ...ports.split(',').filter(Boolean).map((p) => `-p ${p.trim()}`),
    ...envVars.split('\n').filter(Boolean).map((e) => `-e ${e.trim()}`),
    image || '<image>',
    cmd,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Modal title="Run a new container" onClose={onClose} width={560} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleRun()} disabled={running}>
          {running ? <><Spinner size={15} /> Running…</> : <><Play className="mr-1.5 h-4 w-4" /> Run container</>}
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Image *" hint="e.g. nginx:alpine" error={error}>
            <Input className={error ? 'border-destructive' : ''} value={image} onChange={(e) => { setImage(e.target.value); setError(''); }} placeholder="nginx:alpine" autoFocus />
          </Field>
          <Field label="Container name" hint="Optional — auto-generated if blank">
            <Input className="font-mono" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-container" />
          </Field>
        </div>
        <Field label="Port mappings" hint="Comma-separated host:container (e.g. 8080:80, 5432:5432)">
          <Input className="font-mono" value={ports} onChange={(e) => setPorts(e.target.value)} placeholder="8080:80, 443:443" />
        </Field>
        <Field label="Bind address" hint="Interface to bind published ports on">
          <Input className="font-mono" value={bindIp} onChange={(e) => setBindIp(e.target.value)} placeholder="0.0.0.0" />
        </Field>
        <Field label="Environment variables" hint="One per line: KEY=VALUE">
          <textarea className="min-h-[60px] w-full rounded-md border border-input bg-background p-2 font-mono text-sm" value={envVars} onChange={(e) => setEnvVars(e.target.value)} placeholder={'NODE_ENV=production\nPORT=3000'} rows={3} />
        </Field>
        <Field label="Command override" hint="Overrides the image default CMD">
          <Input className="font-mono" value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="/bin/sh" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/40 p-3" onClick={() => setDetach(!detach)}>
            <div>
              <div className="text-[14px] text-foreground">Run detached</div>
              <div className="text-[12px] text-muted-foreground">-d flag</div>
            </div>
            <div className={`h-[18px] w-[34px] rounded-full ${detach ? 'bg-foreground' : 'bg-muted'} relative`}>
              <div className={`absolute top-[2px] h-4 w-4 rounded-full bg-background transition-all ${detach ? 'left-[18px]' : 'left-[2px]'}`} />
            </div>
          </div>
          <div className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/40 p-3" onClick={() => setAutoRemove(!autoRemove)}>
            <div>
              <div className="text-[14px] text-foreground">Auto-remove</div>
              <div className="text-[12px] text-muted-foreground">--rm flag</div>
            </div>
            <div className={`h-[18px] w-[34px] rounded-full ${autoRemove ? 'bg-foreground' : 'bg-muted'} relative`}>
              <div className={`absolute top-[2px] h-4 w-4 rounded-full bg-background transition-all ${autoRemove ? 'left-[18px]' : 'left-[2px]'}`} />
            </div>
          </div>
        </div>
        <Field label="Restart policy">
          <div className="flex flex-wrap gap-1.5">
            {(['no', 'always', 'on-failure', 'unless-stopped'] as const).map((r) => (
              <Button key={r} size="sm" variant={restart === r ? 'default' : 'outline'} onClick={() => setRestart(r)}>
                {r}
              </Button>
            ))}
          </div>
        </Field>
        <div className="rounded-md border border-border bg-muted p-3">
          <div className="mb-1.5 font-mono text-[11.5px] uppercase tracking-wider text-muted-foreground">Preview</div>
          <div className="break-all font-mono text-[13px] leading-relaxed text-muted-foreground">
            <span className="text-foreground">$ </span>
            {preview}
          </div>
        </div>
      </div>
    </Modal>
  );
}

const POPULAR = [
  { name: 'nginx', tag: 'alpine', desc: 'Web server' },
  { name: 'postgres', tag: '15', desc: 'Relational database' },
  { name: 'redis', tag: '7-alpine', desc: 'In-memory store' },
  { name: 'node', tag: '20-slim', desc: 'Node.js runtime' },
  { name: 'python', tag: '3.11', desc: 'Python language' },
  { name: 'alpine', tag: 'latest', desc: 'Minimal Linux' },
  { name: 'ubuntu', tag: '22.04', desc: 'Ubuntu base' },
  { name: 'mysql', tag: '8.0', desc: 'MySQL database' },
];

function PullImageModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('latest');
  const [selected, setSelected] = useState('');
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const imageName = selected || query;
  const filtered = POPULAR.filter((p) => !query || p.name.startsWith(query.toLowerCase()));

  async function handlePull() {
    if (!imageName.trim()) return;
    setPulling(true);
    setProgress(0);
    setError('');
    const reference = `${imageName.trim()}:${tag.trim() || 'latest'}`;
    const notify = useNotificationStore.getState().add;

    if (isTauri()) {
      try {
        let p = 0;
        const stop = await pullImageStream(imageName.trim(), tag.trim() || 'latest', (chunk) => {
          if (chunk.done) {
            setProgress(100);
            setDone(true);
            setPulling(false);
            stop();
            notify('success', `Pulled image "${reference}"`, { view: 'images' });
            return;
          }
          if (chunk.total && chunk.current) p = (chunk.current / chunk.total) * 100;
          else p = Math.min(p + 4, 90);
          setProgress(p);
          setStep(chunk.status || 'Downloading…');
        });
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        notify('error', `Pull failed for "${reference}": ${message}`, {
          view: 'images',
        });
        setPulling(false);
      }
    } else {
      let p = 0;
      const steps = ['Resolving reference…', 'Downloading layers…', 'Verifying checksums…', 'Extracting…', 'Finalising…'];
      const iv = setInterval(() => {
        p += Math.random() * 14 + 3;
        setProgress(Math.min(p, 100));
        setStep(steps[Math.floor((Math.min(p, 99) / 100) * steps.length)]);
        if (p >= 100) {
          clearInterval(iv);
          setDone(true);
          setPulling(false);
          notify('success', `Pulled image "${reference}"`, { view: 'images' });
        }
      }, 140);
    }
  }

  return (
    <Modal title="Pull image" onClose={onClose} width={480} footer={
      done ? <Button onClick={onClose}>Done</Button> : (
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void handlePull()} disabled={!imageName.trim() || pulling}>
            {pulling ? <><Spinner size={15} /> Pulling…</> : <><DownloadCloud className="mr-1.5 h-4 w-4" /> Pull</>}
          </Button>
        </>
      )
    }>
      {done ? (
        <div className="py-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted text-foreground">✓</div>
          <div className="text-[16px] font-semibold text-foreground">Pull complete</div>
          <div className="mt-1 font-mono text-[13px] text-muted-foreground">{imageName}:{tag}</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="flex gap-2">
            <Input className="flex-1 font-mono" placeholder="Search or type image name…" value={query} autoFocus onChange={(e) => { setQuery(e.target.value); setSelected(''); }} />
            <Input className="w-20 font-mono" placeholder="tag" value={tag} onChange={(e) => setTag(e.target.value)} />
          </div>
          <div className="flex max-h-[220px] flex-col gap-1 overflow-y-auto">
            <div className="mb-0.5 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              {query ? 'Results' : 'Popular images'}
            </div>
            {filtered.map((img) => (
              <button key={img.name} onClick={() => { setSelected(img.name); setQuery(img.name); }} className={`flex w-full items-center gap-2.5 rounded-md border px-2.5 py-2 text-left ${selected === img.name ? 'border-foreground/30 bg-muted text-foreground' : 'border-border bg-muted/40 text-foreground'}`}>
                <div className="flex-1 font-mono text-[14.5px] font-medium">
                  {img.name}<span className="font-normal text-muted-foreground">:{img.tag}</span>
                </div>
                <span className="text-[13px] text-muted-foreground">{img.desc}</span>
                {selected === img.name && <span>✓</span>}
              </button>
            ))}
          </div>
          {(pulling || progress > 0) && (
            <div className="rounded-md border border-border bg-muted p-3">
              <div className="mb-1.5 flex justify-between">
                <span className="font-mono text-[13px] text-muted-foreground">{step}</span>
                <span className="font-mono text-[13px] text-foreground">{Math.round(progress)}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted-foreground/20">
                <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-1.5 font-mono text-[12px] text-muted-foreground">{imageName}:{tag}</div>
            </div>
          )}
          {error && <div className="text-[13.5px] text-destructive">{error}</div>}
        </div>
      )}
    </Modal>
  );
}