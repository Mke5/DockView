import React, { useState } from 'react';
import { ChevronDown, ChevronRight, FolderOpen, Layers, Play, Plus, RefreshCw, Square, Trash2, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ComposeStack, ComposeStackStatus, useAppStore, useComposeStore, useNotificationStore } from '../../store';
import { useResizeXRight } from '../shared/useResize';
import { Modal, Field, ViewHeader, StatusBadge, Spinner } from '../shared/ui';
import { isTauri } from '../../backend/utils';
import { invoke } from '@tauri-apps/api/core';
import { ComposeFilter } from '../../store/composeStore';

const FILTERS: { id: ComposeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'partial', label: 'Partial' },
  { id: 'stopped', label: 'Stopped' },
];

const STACK_TEMPLATE = `version: "3.9"
services:
  app:
    image: node:20-slim
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
    depends_on:
      - db

  db:
    image: postgres:15
    environment:
      - POSTGRES_PASSWORD=secret
    volumes:
      - db_data:/var/lib/postgresql/data

volumes:
  db_data:
`;

export default function ComposeView() {
  const { stacks, selectedId, filter, expandedIds, selectStack, setFilter, toggleExpanded, addStack, removeStack, updateStackStatus, updateServiceStatus, restartStack, pullLatest } = useComposeStore();
  const { searchQuery } = useAppStore();

  const [showNewModal, setShowNewModal] = useState(false);
  const [showOpenModal, setShowOpenModal] = useState(false);
  const [pullModal, setPullModal] = useState<ComposeStack | null>(null);
  const [actionLoading, setActionLoading] = useState<Record<string, string>>({});

  const detail = useResizeXRight(340, 260, 580);
  const selected = stacks.find((s) => s.id === selectedId) ?? null;
  const running = stacks.filter((s) => s.status === 'running').length;
  const partial = stacks.filter((s) => s.status === 'partial').length;

  const filtered = stacks.filter((s) => {
    const matchFilter = filter === 'all' || s.status === filter;
    const matchSearch = !searchQuery || s.name.toLowerCase().includes(searchQuery.toLowerCase()) || s.configPath.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });

  async function doStart(stack: ComposeStack) {
    setActionLoading((p) => ({ ...p, [stack.id]: 'start' }));
    try {
      if (isTauri()) await invoke('compose_up', { projectDir: stack.configPath.replace('/docker-compose.yml', '').replace('~/', '') });
      updateStackStatus(stack.id, 'running');
      useNotificationStore.getState().add('success', `Started stack "${stack.name}"`, { view: 'compose' });
    } catch (e) {
      useNotificationStore.getState().add('error', `Could not start "${stack.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'compose' });
    }
    finally { setActionLoading((p) => { const n = { ...p }; delete n[stack.id]; return n; }); }
  }

  async function doStop(stack: ComposeStack) {
    setActionLoading((p) => ({ ...p, [stack.id]: 'stop' }));
    try {
      if (isTauri()) await invoke('compose_down', { projectDir: stack.configPath.replace('/docker-compose.yml', '').replace('~/', '') });
      updateStackStatus(stack.id, 'stopped');
      useNotificationStore.getState().add('info', `Stopped stack "${stack.name}"`, { view: 'compose' });
    } catch (e) {
      useNotificationStore.getState().add('error', `Could not stop "${stack.name}": ${e instanceof Error ? e.message : String(e)}`, { view: 'compose' });
    }
    finally { setActionLoading((p) => { const n = { ...p }; delete n[stack.id]; return n; }); }
  }

  function doRestart(stack: ComposeStack) {
    setActionLoading((p) => ({ ...p, [stack.id]: 'restart' }));
    try { restartStack(stack.id); }
    finally { setActionLoading((p) => { const n = { ...p }; delete n[stack.id]; return n; }); }
  }

  const STATUS_COLOR: Record<ComposeStackStatus, string> = {
    running: 'var(--green)', partial: 'var(--amber)', stopped: 'var(--text-2)', degraded: 'var(--red)',
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Compose" subtitle={`${stacks.length} stacks · ${running} running${partial > 0 ? ' · ' + partial + ' partial' : ''}`} />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowNewModal(true)}><Plus className="mr-1 h-4 w-4" /> New stack</Button>
        <Button size="sm" variant="outline" onClick={() => setShowOpenModal(true)}><FolderOpen className="mr-1 h-4 w-4" /> Open file</Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button key={f.id} size="sm" variant={filter === f.id ? 'default' : 'ghost'} onClick={() => setFilter(f.id)}>{f.label}</Button>
        ))}
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto p-2.5">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
              <Layers className="h-8 w-8 opacity-30" />
              <div>No stacks match the filter.</div>
              <Button size="sm" onClick={() => setShowNewModal(true)}><Plus className="mr-1 h-4 w-4" /> New stack</Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filtered.map((stack) => {
                const expanded = expandedIds.includes(stack.id);
                const isSelected = selectedId === stack.id;
                const loading = actionLoading[stack.id];
                return (
                  <div key={stack.id} className={`overflow-hidden rounded-md border ${isSelected ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'}`}>
                    <div className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5" onClick={() => selectStack(isSelected ? null : stack.id)}>
                      <Button size="icon-xs" variant="ghost" onClick={(e) => { e.stopPropagation(); toggleExpanded(stack.id); }}>
                        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </Button>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
                        <Layers className="h-4 w-4" style={{ color: STATUS_COLOR[stack.status] }} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[15px] font-semibold text-foreground">{stack.name}</span>
                          <StatusBadge status={stack.status} />
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[12px] text-muted-foreground">{stack.configPath}</div>
                      </div>
                      <div className="mr-2.5 flex shrink-0 gap-2.5">
                        <div className="text-center">
                          <div className="font-mono text-[16px] font-semibold text-emerald-500">{stack.services.filter((s) => s.status === 'running').length}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">running</div>
                        </div>
                        <div className="text-center">
                          <div className="font-mono text-[16px] font-semibold text-foreground">{stack.services.length}</div>
                          <div className="font-mono text-[11px] text-muted-foreground">total</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                        {stack.status === 'running' || stack.status === 'partial' ? (
                          <Button size="sm" variant="destructive" className="h-6 px-2 text-[13px]" onClick={() => void doStop(stack)} disabled={!!loading}>
                            {loading === 'stop' ? <Spinner size={14} /> : <><Square className="mr-1 h-4 w-4" /> Stop</>}
                          </Button>
                        ) : (
                          <Button size="sm" className="h-6 px-2 text-[13px]" onClick={() => void doStart(stack)} disabled={!!loading}>
                            {loading === 'start' ? <Spinner size={14} /> : <><Play className="mr-1 h-4 w-4" /> Start</>}
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-6 px-2 text-[13px]" onClick={() => setPullModal(stack)}>
                          <UploadCloud className="mr-1 h-4 w-4" /> Pull
                        </Button>
                        <Button size="icon-xs" variant="ghost" className="text-destructive" onClick={() => { if (confirm('Remove stack "' + stack.name + '"?')) { removeStack(stack.id); if (isSelected) selectStack(null); } }}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {expanded && (
                      <div className="border-t border-border px-3.5 py-2">
                        {stack.services.map((svc) => (
                          <div key={svc.name} className="flex items-center gap-2 py-1.5">
                            <div className={`h-3 w-3 rounded-full ${svc.status === 'running' ? 'bg-emerald-500' : svc.status === 'exited' ? 'bg-muted-foreground' : 'bg-amber-500'}`} />
                            <span className="font-mono text-[14px] text-foreground">{svc.name}</span>
                            <span className="font-mono text-[12px] text-muted-foreground">{svc.image}</span>
                            <div className="ml-auto flex gap-1">
                              <Button size="icon-xs" variant="ghost" onClick={() => updateServiceStatus(stack.id, svc.name, svc.status === 'running' ? 'exited' : 'running')}>
                                {svc.status === 'running' ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selected && (
          <>
            <div ref={detail.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detail.onMouseDown} />
            <div style={{ width: detail.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="font-mono text-[14.5px] font-semibold text-foreground">{selected.name}</div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectStack(null)}>✕</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[13.5px]">
                  {[['Project', selected.project], ['Config', selected.configPath], ['Status', selected.status], ['Created', selected.created], ['Last started', selected.lastStarted], ['Networks', selected.networks.join(', ') || '—'], ['Volumes', selected.volumes.join(', ') || '—']].map(([k, v]) => (
                    <React.Fragment key={k}>
                      <span className="font-mono text-[12px] text-muted-foreground">{k}</span>
                      <span className="font-mono text-[13px] text-foreground break-all">{v}</span>
                    </React.Fragment>
                  ))}
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                  <Button className="w-full justify-center" variant="outline" onClick={() => doRestart(selected)}><RefreshCw className="mr-1.5 h-4 w-4" /> Restart</Button>
                  <Button className="w-full justify-center" variant="destructive" onClick={() => { if (confirm('Remove stack?')) { removeStack(selected.id); selectStack(null); } }}><Trash2 className="mr-1.5 h-4 w-4" /> Remove</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {showNewModal && <NewStackModal onClose={() => setShowNewModal(false)} onAdd={(s) => { addStack(s); setShowNewModal(false); }} />}
      {showOpenModal && <OpenFileModal onClose={() => setShowOpenModal(false)} onOpened={(s) => { addStack(s); setShowOpenModal(false); }} />}
      {pullModal && <PullLatestModal stack={pullModal} onClose={() => setPullModal(null)} onPull={() => { pullLatest(pullModal.id); setPullModal(null); }} />}
    </div>
  );
}

function NewStackModal({ onClose, onAdd }: { onClose: () => void; onAdd: (s: ComposeStack) => void }) {
  const [name, setName] = useState('');
  const [yaml, setYaml] = useState(STACK_TEMPLATE);
  return (
    <Modal title="New compose stack" onClose={onClose} width={560} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!name.trim()} onClick={() => onAdd({ id: 'stack-' + Date.now(), name: name.trim(), project: name.trim(), configPath: `./${name.trim()}/docker-compose.yml`, status: 'stopped', services: [], created: new Date().toISOString().slice(0, 10), lastStarted: '', networks: [], volumes: [] })}>
          <Plus className="mr-1.5 h-4 w-4" /> Create
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="Stack name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="my-stack" autoFocus />
        </Field>
        <Field label="docker-compose.yml">
          <textarea className="min-h-[240px] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-[14px]" value={yaml} onChange={(e) => setYaml(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function OpenFileModal({ onClose, onOpened }: { onClose: () => void; onOpened: (s: ComposeStack) => void }) {
  const [path, setPath] = useState('');
  return (
    <Modal title="Open compose file" onClose={onClose} width={480} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!path.trim()} onClick={() => onOpened({ id: 'stack-' + Date.now(), name: path.split('/').pop()?.replace('.yml', '') || 'stack', project: path.split('/').pop()?.replace('.yml', '') || 'stack', configPath: path.trim(), status: 'stopped', services: [], created: new Date().toISOString().slice(0, 10), lastStarted: '', networks: [], volumes: [] })}>
          <FolderOpen className="mr-1.5 h-4 w-4" /> Open
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Field label="File path">
          <Input className="font-mono" value={path} onChange={(e) => setPath(e.target.value)} placeholder="./docker-compose.yml" autoFocus />
        </Field>
      </div>
    </Modal>
  );
}

function PullLatestModal({ stack, onClose, onPull }: { stack: ComposeStack; onClose: () => void; onPull: () => void }) {
  return (
    <Modal title={`Pull latest — ${stack.name}`} onClose={onClose} width={400} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={onPull}><UploadCloud className="mr-1.5 h-4 w-4" /> Pull</Button>
      </>
    }>
      <p className="text-[15px] leading-relaxed text-muted-foreground">Pull the latest images for all services in <strong className="text-foreground">{stack.name}</strong>?</p>
    </Modal>
  );
}
