import { useState } from 'react';
import { Archive, Plus, RefreshCw, Trash2, UploadCloud, DownloadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RegistryAccount, RegistryRepo, useAppStore, useNotificationStore, useRegistryStore } from '../../store';
import { Modal, Field, ViewHeader, Spinner } from '../shared/ui';
import { useResizeXRight } from '../shared/useResize';
import { isTauri } from '../../backend/utils';
import { pullImageStream } from '../../backend/docker';
import { invoke } from '@tauri-apps/api/core';

export default function RegistryView() {
  const { accounts, selectedAccountId, selectedRepoId, searchQuery, selectAccount, selectRepo, setSearchQuery, connectAccount, addAccount, deleteRepo } = useRegistryStore();
  const { searchQuery: globalSearch } = useAppStore();

  const [showAddRegistry, setShowAddRegistry] = useState(false);
  const [showPushModal, setShowPushModal] = useState(false);
  const [pullModal, setPullModal] = useState<{ repo: RegistryRepo; account: RegistryAccount } | null>(null);
  const [connectTarget, setConnectTarget] = useState<RegistryAccount | null>(null);

  const detail = useResizeXRight(300, 240, 520);
  const effectiveSearch = searchQuery || globalSearch;
  const activeAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;
  const selectedRepo = activeAccount?.repos.find((r) => r.id === selectedRepoId) ?? null;

  const filteredRepos = (activeAccount?.repos ?? []).filter((r) => !effectiveSearch || r.name.toLowerCase().includes(effectiveSearch.toLowerCase()) || r.description.toLowerCase().includes(effectiveSearch.toLowerCase()));

  function handleConnect(id: string) {
    const account = accounts.find((a) => a.id === id);
    if (account) setConnectTarget(account);
  }

  const REGISTRY_ICONS: Record<string, string> = { 'docker.io': '🐳', 'ghcr.io': '🐙', 'gcr.io': '☁️', ecr: '🟧' };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader title="Registry" subtitle={`${accounts.length} registries · ${accounts.filter((a) => a.status === 'connected').length} connected · ${accounts.reduce((a, r) => a + r.repos.length, 0)} repositories`} />
      <div className="flex flex-1 overflow-hidden">
        <div className="flex w-[200px] shrink-0 flex-col overflow-hidden border-r border-border">
          <div className="border-b border-border p-2">
            <Button size="sm" className="w-full justify-center text-[13.5px]" onClick={() => setShowAddRegistry(true)}><Plus className="mr-1 h-4 w-4" /> Add registry</Button>
          </div>
          <div className="flex-1 overflow-y-auto p-1.5">
            {accounts.map((acc) => (
              <button key={acc.id} onClick={() => selectAccount(acc.id)} className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted ${selectedAccountId === acc.id ? 'bg-muted text-foreground' : 'text-muted-foreground'}`}>
                <span className="shrink-0 text-base">{REGISTRY_ICONS[acc.namespace] ?? '📦'}</span>
                <div className="min-w-0 flex-1 text-left">
                  <div className="truncate text-[14.5px] font-medium text-foreground">{acc.name}</div>
                  <div className="truncate font-mono text-[11.5px] text-muted-foreground">{acc.namespace}</div>
                </div>
                <Badge variant={acc.status === 'connected' ? 'default' : 'secondary'} className="text-[11px] px-1.5 py-0.5">{acc.status === 'connected' ? '●' : '○'}</Badge>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2">
            {activeAccount ? (
              <>
                <Input className="max-w-[260px] flex-1 font-mono" placeholder={`Search ${activeAccount.namespace}…`} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                {activeAccount.status === 'connected' && (
                  <>
                    <Button size="sm" onClick={() => setShowPushModal(true)}><UploadCloud className="mr-1 h-4 w-4" /> Push</Button>
                    <Button size="sm" variant="outline"><Plus className="mr-1 h-4 w-4" /> New repo</Button>
                  </>
                )}
                <Button size="sm" variant="ghost" className="ml-auto"><RefreshCw className="h-4 w-4" /></Button>
              </>
            ) : (
              <span className="font-mono text-[14px] text-muted-foreground">Select a registry</span>
            )}
          </div>

          <div className="flex-1 overflow-auto">
            {!activeAccount ? (
              <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
                <Archive className="h-7 w-7 opacity-30" />
                <span>Select a registry to view repositories</span>
              </div>
            ) : activeAccount.status !== 'connected' ? (
              <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-amber-500/20 bg-amber-500/10 text-xl text-amber-500">⚠</div>
                <div className="text-[15px] text-foreground">Registry disconnected</div>
                <Button size="sm" onClick={() => handleConnect(activeAccount.id)}>
                  Connect
                </Button>
              </div>
            ) : filteredRepos.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground"><span>No repositories found</span></div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Repository</TableHead><TableHead>Tags</TableHead><TableHead>Last pushed</TableHead><TableHead>Visibility</TableHead><TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRepos.map((repo) => (
                    <TableRow key={repo.id} className={selectedRepoId === repo.id ? 'bg-muted' : ''} onClick={() => selectRepo(selectedRepoId === repo.id ? null : repo.id)}>
                      <TableCell>
                        <div className="font-mono text-[14px] font-medium text-foreground">{repo.name}</div>
                        {repo.description && <div className="mt-0.5 text-[13px] text-muted-foreground">{repo.description}</div>}
                      </TableCell>
                      <TableCell><Badge variant="secondary" className="font-mono text-[12px]">{repo.tags.length} tags</Badge></TableCell>
                      <TableCell><span className="font-mono text-[13px] text-muted-foreground">{repo.lastPushed}</span></TableCell>
                      <TableCell><Badge variant={repo.isPrivate ? 'secondary' : 'default'}>{repo.isPrivate ? 'private' : 'public'}</Badge></TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          <Button size="icon-sm" variant="ghost" title="Pull" onClick={() => setPullModal({ repo, account: activeAccount })}><DownloadCloud className="h-4 w-4" /></Button>
                          <Button size="icon-sm" variant="ghost" title="Push" onClick={() => setShowPushModal(true)}><UploadCloud className="h-4 w-4" /></Button>
                          <Button size="icon-sm" variant="ghost" className="text-destructive" title="Delete" onClick={() => { if (confirm('Delete repo ' + repo.name + '?')) deleteRepo(activeAccount.id, repo.id); }}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>

          {activeAccount?.status === 'connected' && (
            <div className="border-t border-border bg-muted/40 px-3.5 py-1.5">
              <span className="font-mono text-[12px] text-muted-foreground">{filteredRepos.length} repositories · synced {activeAccount.lastSync}</span>
            </div>
          )}
        </div>

        {selectedRepo && activeAccount && (
          <>
            <div ref={detail.handleRef} className="w-1 cursor-col-resize bg-border" onMouseDown={detail.onMouseDown} />
            <div style={{ width: detail.width }} className="flex shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <div className="font-mono text-[14.5px] font-semibold text-foreground">{selectedRepo.name}</div>
                  <div className="mt-0.5 font-mono text-[12px] text-muted-foreground">{activeAccount.namespace}/{selectedRepo.name}</div>
                </div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectRepo(null)}>✕</Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <div className="mb-3.5 flex flex-wrap gap-1.5">
                  <Badge variant={selectedRepo.isPrivate ? 'secondary' : 'default'}>{selectedRepo.isPrivate ? 'private' : 'public'}</Badge>
                  {selectedRepo.description && <span className="text-[14px] text-muted-foreground">{selectedRepo.description}</span>}
                </div>
                <div className="mb-2 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">Tags</div>
                <div className="flex flex-col gap-1">
                  {selectedRepo.tags.map((tag) => (
                    <div key={tag.name} className="flex items-center gap-2 rounded-md border border-border bg-muted p-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[14px] font-medium text-foreground">{tag.name}</div>
                        <div className="font-mono text-[12px] text-muted-foreground">{tag.size} · {tag.pushed}</div>
                      </div>
                      <Button size="icon-sm" variant="ghost" title="Pull this tag" onClick={() => setPullModal({ repo: selectedRepo, account: activeAccount })}><DownloadCloud className="h-4 w-4" /></Button>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-col gap-1.5">
                  <Button className="w-full justify-center" onClick={() => setPullModal({ repo: selectedRepo, account: activeAccount })}><DownloadCloud className="mr-1.5 h-4 w-4" /> Pull latest</Button>
                  <Button className="w-full justify-center" variant="outline" onClick={() => setShowPushModal(true)}><UploadCloud className="mr-1.5 h-4 w-4" /> Push image</Button>
                  <Button className="w-full justify-center" variant="destructive" onClick={() => { if (confirm('Delete ' + selectedRepo.name + '?')) { deleteRepo(activeAccount.id, selectedRepo.id); selectRepo(null); } }}><Trash2 className="mr-1.5 h-4 w-4" /> Delete repo</Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {showAddRegistry && <AddRegistryModal onClose={() => setShowAddRegistry(false)} onAdd={addAccount} />}
      {showPushModal && <PushImageModal onClose={() => setShowPushModal(false)} accounts={accounts.filter((a) => a.status === 'connected')} />}
      {pullModal && <PullRepoModal repo={pullModal.repo} account={pullModal.account} onClose={() => setPullModal(null)} />}
      {connectTarget && (
        <ConnectRegistryModal
          account={connectTarget}
          onClose={() => setConnectTarget(null)}
          onConnected={() => connectAccount(connectTarget.id)}
        />
      )}
    </div>
  );
}

function ConnectRegistryModal({
  account,
  onClose,
  onConnected,
}: {
  account: RegistryAccount;
  onClose: () => void;
  onConnected: () => void;
}) {
  const notify = useNotificationStore((s) => s.add);
  const [username, setUsername] = useState(account.username ?? '');
  const [password, setPassword] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  async function handleConnect() {
    if (!username.trim()) {
      setError('Username is required.');
      return;
    }
    setConnecting(true);
    setError('');
    try {
      if (isTauri()) {
        await invoke('registry_login', {
          registry: account.namespace,
          username: username.trim(),
          password,
        });
      }
      onConnected();
      notify('success', `Connected to ${account.name}`, { view: 'registry' });
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setConnecting(false);
      notify('error', `Could not connect to ${account.name}: ${message}`, {
        view: 'registry',
      });
    }
  }

  return (
    <Modal title={`Connect ${account.name}`} onClose={onClose} width={420} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleConnect()} disabled={connecting}>
          {connecting ? <><Spinner size={15} /> Connecting…</> : 'Connect'}
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3.5">
        <div className="rounded-md border border-border bg-muted p-3">
          <div className="mb-1 font-mono text-[11.5px] uppercase text-muted-foreground">Registry</div>
          <div className="font-mono text-[14px] font-medium text-foreground">{account.namespace}</div>
        </div>
        <Field label="Username">
          <Input
            value={username}
            onChange={(e) => { setUsername(e.target.value); setError(''); }}
            placeholder="your-username"
            autoFocus
          />
        </Field>
        <Field label="Password / Access Token" hint="Stored securely in the system keychain">
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </Field>
        {error && <div className="text-[14px] text-destructive">{error}</div>}
      </div>
    </Modal>
  );
}

function AddRegistryModal({ onClose, onAdd }: { onClose: () => void; onAdd: (a: RegistryAccount) => void }) {
  const notify = useNotificationStore((s) => s.add);
  const [type, setType] = useState<'dockerhub' | 'ghcr' | 'custom'>('dockerhub');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);

  async function handleConnect() {
    if (!username.trim()) { setError('Username is required.'); return; }
    setConnecting(true);
    try {
      const namespace = type === 'dockerhub' ? 'docker.io' : type === 'ghcr' ? 'ghcr.io' : url.trim();
      if (isTauri()) await invoke('registry_login', { registry: namespace, username: username.trim(), password });
      onAdd({ id: 'reg-' + type + '-' + Date.now(), name: type === 'dockerhub' ? 'Docker Hub' : type === 'ghcr' ? 'GitHub Container Registry' : url.trim(), namespace, username: username.trim(), status: 'connected', lastSync: 'just now', repos: [], isDefault: false });
      notify('success', `Connected to ${namespace}`, { view: 'registry' });
      onClose();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setConnecting(false);
      notify('error', `Registry login failed: ${message}`, { view: 'registry' });
    }
  }

  return (
    <Modal title="Add registry" onClose={onClose} width={440} footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={() => void handleConnect()} disabled={connecting}>
          {connecting ? <><Spinner size={15} /> Connecting…</> : 'Connect'}
        </Button>
      </>
    }>
      <div className="flex flex-col gap-3.5">
        <Field label="Registry type">
          <div className="flex gap-1.5">
            {(['dockerhub', 'ghcr', 'custom'] as const).map((t) => (
              <Button key={t} size="sm" variant={type === t ? 'default' : 'outline'} onClick={() => setType(t)}>
                {t === 'dockerhub' ? 'Docker Hub' : t === 'ghcr' ? 'GitHub' : 'Custom'}
              </Button>
            ))}
          </div>
        </Field>
        {type === 'custom' && (
          <Field label="Registry URL" hint="e.g. registry.example.com">
            <Input className="font-mono" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="registry.example.com" />
          </Field>
        )}
        <Field label="Username">
          <Input className={error ? 'border-destructive' : ''} value={username} onChange={(e) => { setUsername(e.target.value); setError(''); }} placeholder="your-username" autoFocus />
        </Field>
        <Field label="Password / Access Token" hint="Token is stored securely in system keychain">
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        </Field>
        {error && <div className="text-[14px] text-destructive">{error}</div>}
      </div>
    </Modal>
  );
}

function PushImageModal({ onClose, accounts }: { onClose: () => void; accounts: RegistryAccount[] }) {
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [localImage, setLocalImage] = useState('');
  const [tag, setTag] = useState('latest');
  const [repoName, setRepoName] = useState('');
  const [pushing, setPushing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function handlePush() {
    if (!localImage.trim() || !repoName.trim()) { setError('Image and repository name are required.'); return; }
    setPushing(true); setProgress(0); setError('');
    const account = accounts.find((a) => a.id === accountId);
    const dest = (account?.namespace ?? 'docker.io') + '/' + repoName.trim() + ':' + (tag.trim() || 'latest');
    const notify = useNotificationStore.getState().add;
    try {
      if (isTauri()) await invoke('image_push', { image: localImage.trim(), destination: dest });
      let p = 0;
      const iv = setInterval(() => {
        p += Math.random() * 12 + 4;
        setProgress(Math.min(p, 100));
        if (p >= 100) {
          clearInterval(iv);
          setDone(true);
          setPushing(false);
          notify('success', `Pushed image "${dest}"`, { view: 'registry' });
        }
      }, 180);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setPushing(false);
      notify('error', `Push failed for "${dest}": ${message}`, { view: 'registry' });
    }
  }

  return (
    <Modal title="Push image" onClose={onClose} width={480} footer={
      done ? (<Button onClick={onClose}>Done</Button>) : (
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void handlePush()} disabled={pushing}>
            {pushing ? <><Spinner size={15} /> Pushing…</> : <><UploadCloud size={15} /> Push</>}
          </Button>
        </>
      )
    }>
      {done ? (
        <div className="py-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-xl text-emerald-500">✓</div>
          <div className="text-[16px] font-semibold text-foreground">Push complete</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <Field label="Registry">
            <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name} ({a.namespace})</option>))}
            </select>
          </Field>
          <Field label="Local image" hint="Image name and tag from your local images">
            <Input className="font-mono" value={localImage} onChange={(e) => { setLocalImage(e.target.value); setError(''); }} placeholder="nginx:alpine" autoFocus />
          </Field>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label="Repository name">
              <Input className="font-mono" value={repoName} onChange={(e) => setRepoName(e.target.value)} placeholder="my-app" />
            </Field>
            <Field label="Tag">
              <Input className="w-20 font-mono" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="latest" />
            </Field>
          </div>
          {repoName && (
            <div className="rounded-md border border-border bg-muted p-2.5">
              <div className="mb-1 font-mono text-[11.5px] uppercase text-muted-foreground">Destination</div>
              <div className="font-mono text-[14px] text-foreground">{accounts.find((a) => a.id === accountId)?.namespace ?? 'docker.io'}/{repoName}:{tag || 'latest'}</div>
            </div>
          )}
          {pushing && (
            <div>
              <div className="mb-1.5 flex justify-between">
                <span className="font-mono text-[13px] text-muted-foreground">Pushing layers…</span>
                <span className="font-mono text-[13px] text-primary">{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: progress + '%' }} />
              </div>
            </div>
          )}
          {error && <div className="text-[14px] text-destructive">{error}</div>}
        </div>
      )}
    </Modal>
  );
}

function PullRepoModal({ repo, account, onClose }: { repo: RegistryRepo; account: RegistryAccount; onClose: () => void }) {
  const [tag, setTag] = useState(repo.tags[0]?.name ?? 'latest');
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function handlePull() {
    setPulling(true); setProgress(0);
    const fullImage = account.namespace + '/' + repo.name + ':' + tag;
    const notify = useNotificationStore.getState().add;
    try {
      if (isTauri()) {
        const stop = await pullImageStream(fullImage, tag, (chunk) => {
          if (chunk.done) {
            setProgress(100);
            setDone(true);
            setPulling(false);
            stop();
            notify('success', `Pulled image "${fullImage}"`, { view: 'registry' });
            return;
          }
          setProgress((p) => Math.min(p + 5, 90));
        });
      } else {
        let p = 0;
        const iv = setInterval(() => {
          p += Math.random() * 14 + 4;
          setProgress(Math.min(p, 100));
          if (p >= 100) {
            clearInterval(iv);
            setDone(true);
            setPulling(false);
            notify('success', `Pulled image "${fullImage}"`, { view: 'registry' });
          }
        }, 140);
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setPulling(false);
      notify('error', `Pull failed for "${fullImage}": ${message}`, { view: 'registry' });
    }
  }

  return (
    <Modal title={`Pull ${repo.name}`} onClose={onClose} width={420} footer={
      done ? (<Button onClick={onClose}>Done</Button>) : (
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void handlePull()} disabled={pulling}>
            {pulling ? <><Spinner size={15} /> Pulling…</> : <><DownloadCloud size={15} /> Pull</>}
          </Button>
        </>
      )
    }>
      {done ? (
        <div className="py-4 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-xl text-emerald-500">✓</div>
          <div className="text-[15px] font-semibold text-foreground">Pull complete</div>
          <div className="mt-1 font-mono text-[13px] text-muted-foreground">{account.namespace}/{repo.name}:{tag}</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="rounded-md border border-border bg-muted p-2.5">
            <div className="mb-1 font-mono text-[11.5px] uppercase text-muted-foreground">Image</div>
            <div className="font-mono text-[15px] font-medium text-foreground">{account.namespace}/{repo.name}</div>
          </div>
          <Field label="Tag">
            <select className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm" value={tag} onChange={(e) => setTag(e.target.value)}>
              {repo.tags.length > 0 ? repo.tags.map((t) => (<option key={t.name} value={t.name}>{t.name} ({t.size})</option>)) : (<option value="latest">latest</option>)}
            </select>
          </Field>
          {(pulling || progress > 0) && (
            <div>
              <div className="mb-1.5 flex justify-between">
                <span className="font-mono text-[13px] text-muted-foreground">Downloading…</span>
                <span className="font-mono text-[13px] text-primary">{Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary transition-all" style={{ width: progress + '%' }} />
              </div>
            </div>
          )}
          {error && <div className="text-[14px] text-destructive">{error}</div>}
        </div>
      )}
    </Modal>
  );
}
