import React, { useEffect, useRef, useState } from 'react';
import {
  Hammer,
  FileText,
  Trash2,
  Plus,
  RefreshCw,
  Square,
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
  useAppStore,
  useVolumeStore,
  useNetworkStore,
  useBuildStore,
  useContainerStore,
  useNotificationStore,
  Network,
  Volume,
  BuildRecord,
} from '../../store';
import { ViewHeader, StatusBadge, Modal, Field, Spinner } from '../shared/ui';
import { useResizeXRight } from '../shared/useResize';
import { isTauri } from '../../backend/utils';
import { toStoreVolume } from '../../backend/bridge';
import {
  buildImage,
  createVolume,
  createNetwork,
  pruneVolumes,
  removeVolume as removeVolumeBackend,
  removeNetwork as removeNetworkBackend,
  getContainerLogs,
  streamContainerLogs,
} from '../../backend';

// ─── Volumes ──────────────────────────────────────────────────────────────────

export function VolumesView() {
  const { volumes, selectedId, filter, selectVolume, setFilter, removeVolume, pruneUnused, addVolume } = useVolumeStore();
  const { searchQuery } = useAppStore();
  const [showCreate, setShowCreate] = useState(false);
  const [showBrowse, setShowBrowse] = useState<Volume | null>(null);
  const [confirmPrune, setConfirmPrune] = useState(false);
  const detail = useResizeXRight(280, 220, 480);

  const FILTERS = [{ id: 'all', label: 'All' }, { id: 'in-use', label: 'In use' }, { id: 'unused', label: 'Unused' }] as const;
  const filtered = volumes.filter((v) => {
    const matchFilter = filter === 'all' || (filter === 'in-use' && v.inUse) || (filter === 'unused' && !v.inUse);
    const matchSearch = !searchQuery || v.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });
  const selected = volumes.find((v) => v.id === selectedId) ?? null;
  const unused = volumes.filter((v) => !v.inUse);

  async function handleRemove(v: Volume) {
    if (!confirm('Remove volume ' + v.name + '?')) return;
    try {
      if (isTauri()) await removeVolumeBackend(v.name);
      removeVolume(v.id);
      if (selectedId === v.id) selectVolume(null);
      useNotificationStore.getState().add('success', `Removed volume "${v.name}"`, { view: 'volumes' });
    } catch (e: unknown) {
      useNotificationStore.getState().add('error', `Could not remove volume "${v.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'volumes' });
    }
  }

  async function handlePrune() {
    try {
      if (isTauri()) await pruneVolumes();
      pruneUnused();
      setConfirmPrune(false);
      useNotificationStore.getState().add('success', `Pruned ${unused.length} unused volume${unused.length === 1 ? '' : 's'}`, { view: 'volumes' });
    } catch (e: unknown) {
      useNotificationStore.getState().add('error', `Volume prune failed: ${e instanceof Error ? e.message : String(e)}`, { view: 'volumes' });
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Volumes" subtitle={`${volumes.length} volumes · ${unused.length} unused`} />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowCreate(true)}><Plus className="mr-1 h-4 w-4" /> Create</Button>
        <Button size="sm" variant="outline" onClick={() => setConfirmPrune(true)} disabled={unused.length === 0}>
          <Trash2 className="mr-1 h-4 w-4" /> Prune ({unused.length})
        </Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'ghost'} onClick={() => setFilter(f.id)}>{f.label}</Button>
        ))}
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Driver</TableHead><TableHead>Mountpoint</TableHead><TableHead>Size</TableHead><TableHead>Status</TableHead><TableHead>Created</TableHead><TableHead className="w-[80px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((v) => (
                <TableRow key={v.id} className={selectedId === v.id ? 'bg-muted' : ''} onClick={() => selectVolume(selectedId === v.id ? null : v.id)}>
                  <TableCell><span className="font-mono text-[14px] font-medium text-foreground">{v.name}</span></TableCell>
                  <TableCell><Badge variant="secondary" className="font-mono text-[12px]">{v.driver}</Badge></TableCell>
                  <TableCell><span className="font-mono text-[12.5px] text-muted-foreground">{v.mountpoint}</span></TableCell>
                  <TableCell><span className="font-mono text-[13px]">{v.size}</span></TableCell>
                  <TableCell><Badge variant={v.inUse ? 'default' : 'secondary'}>{v.inUse ? 'in use' : 'unused'}</Badge></TableCell>
                  <TableCell><span className="font-mono text-[13px] text-muted-foreground">{v.created}</span></TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      <Button size="icon-sm" variant="ghost" title="Browse" onClick={() => setShowBrowse(v)}><FileText className="h-4 w-4" /></Button>
                      <Button size="icon-sm" variant="ghost" className="text-destructive" title="Remove" onClick={() => void handleRemove(v)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (<TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No volumes found.</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
        {selected && (
          <>
            <div ref={detail.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detail.onMouseDown} />
            <div style={{ width: detail.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="font-mono text-[14.5px] font-semibold text-foreground">{selected.name}</div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectVolume(null)}>✕</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <Badge variant={selected.inUse ? 'default' : 'secondary'}>{selected.inUse ? 'in use' : 'unused'}</Badge>
                <div className="mt-3.5">
                  <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Details</div>
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13.5px]">
                    {[['Driver', selected.driver], ['Mount', selected.mountpoint], ['Size', selected.size], ['Created', selected.created]].map(([k, v]) => (
                      <React.Fragment key={k}>
                        <span className="font-mono text-[12px] text-muted-foreground">{k}</span>
                        <span className="font-mono text-[13px] text-foreground break-all">{v}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                  <Button className="w-full justify-center" variant="outline" onClick={() => setShowBrowse(selected)}><FileText className="mr-1.5 h-4 w-4" /> Browse</Button>
                  <Button className="w-full justify-center" variant="destructive" onClick={() => void handleRemove(selected)}><Trash2 className="mr-1.5 h-4 w-4" /> Remove</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      {showCreate && <CreateVolumeModal onClose={() => setShowCreate(false)} onCreated={addVolume} />}
      {confirmPrune && (
        <Modal title="Prune unused volumes" onClose={() => setConfirmPrune(false)} width={380} footer={
          <>
            <Button variant="outline" onClick={() => setConfirmPrune(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => void handlePrune()}><Trash2 className="mr-1.5 h-4 w-4" /> Prune {unused.length}</Button>
          </>
        }>
          <p className="text-[15px] leading-relaxed text-muted-foreground">Remove <strong className="text-foreground">{unused.length} unused volumes</strong>. This cannot be undone.</p>
        </Modal>
      )}
      {showBrowse && (
        <Modal
          title={`Volume — ${showBrowse.name}`}
          onClose={() => setShowBrowse(null)}
          width={520}
          footer={
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(showBrowse.mountpoint);
                useNotificationStore.getState().add('success', 'Mountpoint copied to clipboard', { toast: false });
              }}
            >
              Copy mountpoint
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="rounded-md border border-border bg-muted p-4 font-mono text-[14px] leading-relaxed text-foreground">
              {showBrowse.mountpoint}
            </div>
            <div className="text-[13.5px] leading-relaxed text-muted-foreground">
              Volume contents live on the Docker host at the mountpoint above. Open it
              with your file manager or run{' '}
              <span className="font-mono text-foreground">
                docker run --rm -v {showBrowse.name}:/data alpine ls -la /data
              </span>{' '}
              to inspect it from a container.
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CreateVolumeModal({ onClose, onCreated }: { onClose: () => void; onCreated: (v: Volume) => void }) {
  const [name, setName] = useState('');
  const [driver, setDriver] = useState('local');
  const [error, setError] = useState('');

  async function handleCreate() {
    if (!name.trim()) { setError('Name is required.'); return; }
    try {
      let volume: Volume;
      if (isTauri()) volume = toStoreVolume(await createVolume(name.trim(), driver));
      else volume = { id: 'vol-' + name.trim(), name: name.trim(), driver, mountpoint: '/var/lib/docker/volumes/' + name.trim(), size: '0 B', sizeBytes: 0, created: new Date().toISOString().slice(0, 10), inUse: false, containers: [], scope: 'local', labels: {} };
      onCreated(volume);
      onClose();
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
  }

  return (
    <Modal title="Create volume" onClose={onClose} width={400} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleCreate()}><Plus className="mr-1.5 h-4 w-4" /> Create</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="Volume name" error={error}>
          <Input className={`font-mono ${error ? 'border-destructive' : ''}`} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="my-volume" autoFocus />
        </Field>
        <Field label="Driver">
          <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm" value={driver} onChange={(e) => setDriver(e.target.value)}>
            {['local', 'nfs', 'tmpfs'].map((d) => (<option key={d} value={d}>{d}</option>))}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

// ─── Networks ─────────────────────────────────────────────────────────────────

export function NetworksView() {
  const { networks, selectedId, filter, selectNetwork, setFilter, removeNetwork, addNetwork } = useNetworkStore();
  const { searchQuery } = useAppStore();
  const [showCreate, setShowCreate] = useState(false);
  const detail = useResizeXRight(280, 220, 480);

  const FILTERS = [{ id: 'all', label: 'All' }, { id: 'custom', label: 'Custom' }, { id: 'default', label: 'Default' }] as const;
  const filtered = networks.filter((n) => {
    const matchFilter = filter === 'all' || (filter === 'custom' && !n.isDefault) || (filter === 'default' && n.isDefault);
    const matchSearch = !searchQuery || n.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });
  const selected = networks.find((n) => n.id === selectedId) ?? null;

  async function handleRemove(n: Network) {
    if (n.isDefault) { alert('Cannot remove default networks.'); return; }
    if (!confirm('Remove network ' + n.name + '?')) return;
    try {
      if (isTauri()) await removeNetworkBackend(n.id);
      removeNetwork(n.id);
      if (selectedId === n.id) selectNetwork(null);
      useNotificationStore.getState().add('success', `Removed network "${n.name}"`, { view: 'networks' });
    } catch (e: unknown) {
      useNotificationStore.getState().add('error', `Could not remove network "${n.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'networks' });
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Networks" subtitle={`${networks.length} networks · ${networks.filter((n) => !n.isDefault).length} custom`} />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowCreate(true)}><Plus className="mr-1 h-4 w-4" /> Create</Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'ghost'} onClick={() => setFilter(f.id)}>{f.label}</Button>
        ))}
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Driver</TableHead><TableHead>Subnet</TableHead><TableHead>Containers</TableHead><TableHead>Created</TableHead><TableHead className="w-[60px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((n) => (
                <TableRow key={n.id} className={selectedId === n.id ? 'bg-muted' : ''} onClick={() => selectNetwork(selectedId === n.id ? null : n.id)}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[14px] font-medium text-foreground">{n.name}</span>
                      {n.isDefault && <Badge variant="secondary" className="text-[11px]">default</Badge>}
                    </div>
                  </TableCell>
                  <TableCell><Badge variant="secondary" className="font-mono text-[12px]">{n.driver}</Badge></TableCell>
                  <TableCell><span className="font-mono text-[12.5px] text-muted-foreground">{n.subnet || '—'}</span></TableCell>
                  <TableCell><span className="font-mono text-[13px]">{n.containers.length}</span></TableCell>
                  <TableCell><span className="font-mono text-[13px] text-muted-foreground">{n.created}</span></TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {!n.isDefault && (
                      <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => void handleRemove(n)}><Trash2 className="h-4 w-4" /></Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (<TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No networks found.</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
        {selected && (
          <>
            <div ref={detail.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detail.onMouseDown} />
            <div style={{ width: detail.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="font-mono text-[14.5px] font-semibold text-foreground">{selected.name}</div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectNetwork(null)}>✕</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13.5px]">
                  {[['Driver', selected.driver], ['ID', selected.id.slice(0, 12)], ['Subnet', selected.subnet || '—'], ['Gateway', selected.gateway || '—'], ['Created', selected.created], ['Internal', selected.internal ? 'Yes' : 'No'], ['IPv6', selected.enableIPv6 ? 'Enabled' : 'Disabled']].map(([k, v]) => (
                    <React.Fragment key={k}>
                      <span className="font-mono text-[12px] text-muted-foreground">{k}</span>
                      <span className="font-mono text-[13px] text-foreground">{v}</span>
                    </React.Fragment>
                  ))}
                </div>
                {selected.containers.length > 0 && (
                  <div className="mt-3.5">
                    <div className="mb-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Connected containers</div>
                    <div className="flex flex-wrap gap-1">
                      {selected.containers.map((c, i) => {
                        const name = typeof c === 'string' ? c : c.name;
                        return <Badge key={i} variant="secondary" className="font-mono text-[12px]">{name}</Badge>;
                      })}
                    </div>
                  </div>
                )}
                {!selected.isDefault && (
                  <div className="mt-4">
                    <Button className="w-full justify-center" variant="destructive" onClick={() => void handleRemove(selected)}><Trash2 className="mr-1.5 h-4 w-4" /> Remove</Button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
      {showCreate && <CreateNetworkModal onClose={() => setShowCreate(false)} onCreated={addNetwork} />}
    </div>
  );
}

function CreateNetworkModal({ onClose, onCreated }: { onClose: () => void; onCreated: (n: Network) => void }) {
  const [name, setName] = useState('');
  const [driver, setDriver] = useState('bridge');
  const [subnet, setSubnet] = useState('');
  const [internal, setInternal] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate() {
    if (!name.trim()) { setError('Name is required.'); return; }
    try {
      let network: Network;
      if (isTauri()) {
        const id = await createNetwork({ name: name.trim(), driver, subnet: subnet.trim() || undefined, internal, attachable: true, labels: {} });
        network = { id, name: name.trim(), driver, subnet: subnet.trim() || undefined, gateway: undefined, created: new Date().toISOString().slice(0, 10), containers: [], isDefault: false, internal, enableIPv6: false, scope: 'local' };
      } else {
        network = { id: 'net-' + Date.now(), name: name.trim(), driver, subnet: subnet.trim() || undefined, gateway: undefined, created: new Date().toISOString().slice(0, 10), containers: [], isDefault: false, internal, enableIPv6: false, scope: 'local' };
      }
      onCreated(network);
      onClose();
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
  }

  return (
    <Modal title="Create network" onClose={onClose} width={420} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleCreate()}><Plus className="mr-1.5 h-4 w-4" /> Create</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="Network name" error={error}>
          <Input className={`font-mono ${error ? 'border-destructive' : ''}`} value={name} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="my-network" autoFocus />
        </Field>
        <Field label="Driver">
          <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm" value={driver} onChange={(e) => setDriver(e.target.value)}>
            {['bridge', 'overlay', 'host', 'macvlan', 'none'].map((d) => (<option key={d} value={d}>{d}</option>))}
          </select>
        </Field>
        <Field label="Subnet (optional)" hint="e.g. 172.20.0.0/16">
          <Input className="font-mono" value={subnet} onChange={(e) => setSubnet(e.target.value)} placeholder="172.20.0.0/16" />
        </Field>
        <div className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-muted/40 p-3" onClick={() => setInternal(!internal)}>
          <div>
            <div className="text-[14.5px] text-foreground">Internal network</div>
            <div className="text-[12px] text-muted-foreground">Restrict external access</div>
          </div>
          <div className={`h-[18px] w-[34px] rounded-full ${internal ? 'bg-foreground' : 'bg-muted'} relative`}>
            <div className={`absolute top-[2px] h-4 w-4 rounded-full bg-background transition-all ${internal ? 'left-[18px]' : 'left-[2px]'}`} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── Builds ───────────────────────────────────────────────────────────────────

export function BuildsView() {
  const { builds, selectedId, filter, selectBuild, setFilter, clearBuild, clearAll, addBuild, updateBuild, cancelBuild } = useBuildStore();
  const { searchQuery } = useAppStore();
  const notify = useNotificationStore((s) => s.add);
  const [showNewBuild, setShowNewBuild] = useState(false);
  const detail = useResizeXRight(300, 240, 520);

  async function handleRebuild(build: BuildRecord) {
    const startedAt = new Date().toLocaleString();
    const started = Date.now();
    updateBuild(build.id, {
      status: 'building',
      startedAt,
      finishedAt: '',
      duration: '',
      durationMs: 0,
      logs: ['Rebuilding…'],
      error: undefined,
    });
    try {
      if (isTauri()) {
        await buildImage(
          build.image,
          build.dockerfile || 'Dockerfile',
          build.context || '.'
        );
      }
      const durationMs = Date.now() - started;
      updateBuild(build.id, {
        status: 'success',
        finishedAt: new Date().toLocaleString(),
        duration: `${(durationMs / 1000).toFixed(1)}s`,
        durationMs,
        logs: [...(build.logs ?? []), 'Build completed successfully.'],
      });
      notify('success', `Built image "${build.image}"`, { view: 'builds' });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      const durationMs = Date.now() - started;
      updateBuild(build.id, {
        status: 'failed',
        finishedAt: new Date().toLocaleString(),
        duration: `${(durationMs / 1000).toFixed(1)}s`,
        durationMs,
        error: message,
        logs: [...(build.logs ?? []), `ERROR ${message}`],
      });
      notify('error', `Build failed for "${build.image}": ${message}`, {
        view: 'builds',
      });
    }
  }

  const FILTERS = [{ id: 'all', label: 'All' }, { id: 'success', label: 'Success' }, { id: 'failed', label: 'Failed' }, { id: 'building', label: 'Building' }] as const;
  const filtered = builds.filter((b) => {
    const matchFilter = filter === 'all' || b.status === filter;
    const matchSearch = !searchQuery || b.image.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });
  const selected = builds.find((b) => b.id === selectedId) ?? null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Builds" subtitle={`${builds.length} builds · ${builds.filter((b) => b.status === 'building').length} in progress`} />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowNewBuild(true)}><Hammer className="mr-1 h-4 w-4" /> New build</Button>
        <Button size="sm" variant="destructive" onClick={() => { if (confirm('Clear all build records?')) clearAll(); }} disabled={builds.length === 0}>
          <Trash2 className="mr-1 h-4 w-4" /> Clear all
        </Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'ghost'} onClick={() => setFilter(f.id)}>{f.label}</Button>
        ))}
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Image</TableHead><TableHead>Status</TableHead><TableHead>Duration</TableHead><TableHead>Size</TableHead><TableHead>Started</TableHead><TableHead className="w-[100px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((b) => (
                <TableRow key={b.id} className={selectedId === b.id ? 'bg-muted' : ''} onClick={() => selectBuild(selectedId === b.id ? null : b.id)}>
                  <TableCell>
                    <div>
                      <div className="font-mono text-[14px] font-medium text-foreground">{b.image}</div>
                      {b.dockerfile && <div className="font-mono text-[12px] text-muted-foreground">{b.dockerfile}</div>}
                    </div>
                  </TableCell>
                  <TableCell><StatusBadge status={b.status} /></TableCell>
                  <TableCell><span className="font-mono text-[13px]">{b.status === 'building' ? '…' : (b.durationMs / 1000).toFixed(1) + 's'}</span></TableCell>
                  <TableCell><span className="font-mono text-[13px]">{b.size}</span></TableCell>
                  <TableCell><span className="font-mono text-[13px] text-muted-foreground">{b.startedAt}</span></TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      {b.status === 'building' ? (
                        <Button size="icon-sm" variant="ghost" className="text-destructive" title="Cancel" onClick={() => cancelBuild(b.id)}><Square className="h-4 w-4" /></Button>
                      ) : (
                        <Button size="icon-sm" variant="ghost" title="Rebuild" onClick={() => void handleRebuild(b)}><RefreshCw className="h-4 w-4" /></Button>
                      )}
                      <Button size="icon-sm" variant="ghost" title="Clear" onClick={() => clearBuild(b.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (<TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No builds found.</TableCell></TableRow>)}
            </TableBody>
          </Table>
        </div>
        {selected && (
          <>
            <div ref={detail.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detail.onMouseDown} />
            <div style={{ width: detail.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="font-mono text-[14.5px] font-semibold text-foreground">{selected.image}</div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectBuild(null)}>✕</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <StatusBadge status={selected.status} />
                <div className="mt-3.5">
                  <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Details</div>
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13.5px]">
                    {[['Dockerfile', selected.dockerfile || '—'], ['Context', selected.context || '—'], ['Duration', (selected.durationMs / 1000).toFixed(1) + 's'], ['Size', selected.size], ['Started', selected.startedAt], ['Layers', selected.layers?.toString() ?? '—']].map(([k, v]) => (
                      <React.Fragment key={k}>
                        <span className="font-mono text-[12px] text-muted-foreground">{k}</span>
                        <span className="font-mono text-[13px] text-foreground">{v}</span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
                {selected.logs && selected.logs.length > 0 && (
                  <div className="mt-3.5">
                    <div className="mb-1.5 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Logs</div>
                    <div className="max-h-[200px] overflow-auto rounded-md border border-border bg-muted p-2">
                      {selected.logs.slice(-20).map((line, i) => (
                        <div key={i} className={`font-mono text-[12.5px] mb-0.5 ${line.startsWith('ERROR') ? 'text-destructive' : 'text-muted-foreground'}`}>{line}</div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-col gap-1.5">
                  <Button className="w-full justify-center" variant="outline" onClick={() => void handleRebuild(selected)}><RefreshCw className="mr-1.5 h-4 w-4" /> Rebuild</Button>
                  <Button className="w-full justify-center" variant="destructive" onClick={() => { clearBuild(selected.id); selectBuild(null); }}><Trash2 className="mr-1.5 h-4 w-4" /> Clear</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      {showNewBuild && <NewBuildModal onClose={() => setShowNewBuild(false)} onAdd={addBuild} />}
    </div>
  );
}

function NewBuildModal({ onClose, onAdd }: { onClose: () => void; onAdd: (b: BuildRecord) => void }) {
  const [image, setImage] = useState('');
  const [dockerfile, setDockerfile] = useState('./Dockerfile');
  const [context, setContext] = useState('.');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState('');
  const notify = useNotificationStore((s) => s.add);

  async function handleBuild() {
    if (!image.trim()) { setError('Image name is required.'); return; }
    setBuilding(true);
    setError('');
    const started = Date.now();
    const startedAt = new Date().toLocaleString();
    const id = 'build-' + started;
    const base = { id, shortId: id, image: image.trim(), dockerfile, context, trigger: 'manual' as const, platform: 'linux/amd64', cacheUsed: false, steps: [], tags: [image.trim()] };
    try {
      if (isTauri()) await buildImage(image.trim(), dockerfile, context);
      const durationMs = Date.now() - started;
      onAdd({ ...base, status: 'success', duration: `${(durationMs / 1000).toFixed(1)}s`, durationMs, startedAt, finishedAt: new Date().toLocaleString(), size: '—', sizeBytes: 0, logs: ['Build completed successfully.'] });
      notify('success', `Built image "${image.trim()}"`, { view: 'builds' });
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      const durationMs = Date.now() - started;
      setError(message);
      setBuilding(false);
      onAdd({ ...base, status: 'failed', duration: `${(durationMs / 1000).toFixed(1)}s`, durationMs, startedAt, finishedAt: new Date().toLocaleString(), size: '—', sizeBytes: 0, logs: [`ERROR ${message}`], error: message });
      notify('error', `Build failed for "${image.trim()}": ${message}`, { view: 'builds' });
    }
  }

  return (
    <Modal title="New build" onClose={onClose} width={480} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleBuild()} disabled={building}>
          {building ? <><Spinner size={15} /> Building…</> : <><Hammer size={15} /> Build</>}
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="Image name & tag *" error={error}>
          <Input className={`font-mono ${error ? 'border-destructive' : ''}`} value={image} onChange={(e) => { setImage(e.target.value); setError(''); }} placeholder="my-app:latest" autoFocus />
        </Field>
        <Field label="Dockerfile" hint="Path relative to build context">
          <Input className="font-mono" value={dockerfile} onChange={(e) => setDockerfile(e.target.value)} />
        </Field>
        <Field label="Build context">
          <Input className="font-mono" value={context} onChange={(e) => setContext(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

// ─── Logs ─────────────────────────────────────────────────────────────────────

interface LogRow { id: string; time: string; stream: 'stdout' | 'stderr'; src: string; msg: string; }

const STREAM_COLOR: Record<string, string> = { stdout: 'var(--green)', stderr: 'var(--red)' };

function formatLogTime(ts: string): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return ts;
  return d.toLocaleTimeString(undefined, { hour12: false });
}

export function LogsView() {
  const { containers } = useContainerStore();
  const logsTargetContainerId = useAppStore((s) => s.logsTargetContainerId);
  const setLogsTargetContainerId = useAppStore((s) => s.setLogsTargetContainerId);

  const [containerId, setContainerId] = useState('');
  const [streamFilter, setStreamFilter] = useState<'all' | 'stdout' | 'stderr'>('all');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<LogRow[]>([]);
  const [follow, setFollow] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const stopStreamRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logsTargetContainerId) { setContainerId(logsTargetContainerId); setLogsTargetContainerId(null); }
    else if (!containerId && containers.length > 0) setContainerId(containers[0].id);
  }, [logsTargetContainerId, setLogsTargetContainerId, containerId, containers]);

  useEffect(() => {
    stopStreamRef.current?.();
    if (!containerId || !isTauri()) return;
    let cancelled = false;
    setError('');
    void (async () => {
      try {
        const initial = await getContainerLogs(containerId, 200);
        if (cancelled) return;
        const container = containers.find((c) => c.id === containerId);
        setRows(initial.map((l) => ({ id: `${l.timestamp}-${l.message}`, time: formatLogTime(l.timestamp), stream: l.stream, src: container?.name ?? l.containerName ?? containerId.slice(0, 12), msg: l.message })));
        if (follow) {
          stopStreamRef.current = await streamContainerLogs(containerId, (chunk) => {
            if (cancelled) return;
            const containerName = container?.name ?? chunk.containerName;
            setRows((prev) => {
              const next = [...prev, { id: `${chunk.timestamp}-${chunk.message}-${Math.random()}`, time: formatLogTime(chunk.timestamp), stream: chunk.stream, src: containerName ?? containerId.slice(0, 12), msg: chunk.message }];
              return next.length > 500 ? next.slice(-500) : next;
            });
          }, { tail: 0, follow: true });
        }
      } catch (e) {
        if (!cancelled) { setError(e instanceof Error ? e.message : String(e)); setRows([]); }
      }
    })();
    return () => { cancelled = true; stopStreamRef.current?.(); stopStreamRef.current = null; };
  }, [containerId, follow, containers]);

  useEffect(() => { if (follow && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [rows, follow]);

  async function handleRefresh() {
    if (!containerId) return;
    setRefreshing(true);
    try {
      const latest = await getContainerLogs(containerId, 200);
      const container = containers.find((c) => c.id === containerId);
      setRows(latest.map((l) => ({ id: `${l.timestamp}-${l.message}`, time: formatLogTime(l.timestamp), stream: l.stream, src: container?.name ?? l.containerName ?? containerId.slice(0, 12), msg: l.message })));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setRefreshing(false); }
  }

  const visible = rows.filter((r) => (streamFilter === 'all' || r.stream === streamFilter) && (!search || r.msg.toLowerCase().includes(search.toLowerCase())));

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Logs" subtitle="Live container output" />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <select className="h-8 w-[220px] rounded-md border border-input bg-background px-2 text-sm" value={containerId} onChange={(e) => setContainerId(e.target.value)}>
          <option value="">Select a container…</option>
          {containers.map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.status})</option>))}
        </select>
        <Input className="w-[200px] font-mono" placeholder="Search logs…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="mx-1 h-4 w-px bg-border" />
        {(['all', 'stdout', 'stderr'] as const).map((f) => (
          <Button key={f} size="sm" variant={streamFilter === f ? 'default' : 'ghost'} onClick={() => setStreamFilter(f)}>{f}</Button>
        ))}
        <Button size="sm" variant={follow ? 'default' : 'outline'} onClick={() => setFollow((f) => !f)} disabled={!isTauri()}>{follow ? 'Following' : 'Follow'}</Button>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => void handleRefresh()} disabled={refreshing || !containerId}>
          <RefreshCw className={`mr-1 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>
      {!isTauri() && (
        <div className="border-b border-border px-3.5 py-1.5 text-[13px] text-amber-500">Logs require the native app — Docker socket is unavailable in the browser.</div>
      )}
      {error && (
        <div className="border-b border-border px-3.5 py-2 text-[14px] text-destructive">{error}</div>
      )}
      <div ref={scrollRef} className="flex-1 overflow-auto bg-muted/30 font-mono text-[13.5px]">
        {visible.length === 0 && (
          <div className="px-3.5 py-3 text-muted-foreground">{containerId ? 'No matching log lines yet…' : 'Select a container to view its logs'}</div>
        )}
        {visible.map((l) => (
          <div key={l.id} className="flex items-baseline gap-3 border-b border-border px-3.5 py-1">
            <span className="w-14 shrink-0 text-muted-foreground">{l.time}</span>
            <span className="w-12 shrink-0 font-semibold" style={{ color: STREAM_COLOR[l.stream] }}>{l.stream}</span>
            <span className="w-[100px] shrink-0 truncate text-muted-foreground">{l.src}</span>
            <span className="flex-1 text-foreground">{l.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}