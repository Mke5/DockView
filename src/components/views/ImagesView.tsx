import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  DownloadCloud,
  RefreshCw,
  Scissors,
  UploadCloud,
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
import { Progress } from '@/components/ui/progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DockerImage, useAppStore, useImageStore } from '../../store';
import { ImageSortKey } from '../../store/imageStore';
import { useResizeXRight } from '../shared/useResize';
import { Modal, Field, ViewHeader, KVRow, Spinner } from '../shared/ui';
import {
  removeImage,
  pruneImages,
  pullImageStream,
} from '../../backend/docker';
import { isTauri } from '../../backend/utils';

type ImageFilter = 'all' | 'in-use' | 'unused';
const FILTERS: { id: ImageFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in-use', label: 'In use' },
  { id: 'unused', label: 'Unused' },
];
const SORTS: { key: ImageSortKey; label: string }[] = [
  { key: 'repository', label: 'Repository' },
  { key: 'tag', label: 'Tag' },
  { key: 'size', label: 'Size' },
  { key: 'created', label: 'Created' },
];

function totalSizeGB(images: DockerImage[]) {
  const b = images.reduce((a, i) => a + i.sizeBytes, 0);
  return b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${(b / 1e6).toFixed(0)} MB`;
}

const REPO_COLORS: Record<string, string> = {
  nginx: '#009900',
  node: '#68a063',
  postgres: '#336791',
  redis: '#d82c20',
  python: '#3776ab',
  ubuntu: '#e95420',
  alpine: '#0d597f',
  mysql: '#00758f',
  mongo: '#13aa52',
};

function repoColor(name: string) {
  return (
    REPO_COLORS[name.split('/').pop()?.split(':')[0] || ''] || 'var(--blue)'
  );
}

export default function ImagesView() {
  const {
    images,
    selectedId,
    filter,
    sortKey,
    sortDir,
    selectImage,
    setFilter,
    setSort,
    removeImage: removeFromStore,
    pruneUnused,
  } = useImageStore();
  const { searchQuery } = useAppStore();

  const [showPullModal, setShowPullModal] = useState(false);
  const [showPushModal, setShowPushModal] = useState<DockerImage | null>(null);
  const [confirmPrune, setConfirmPrune] = useState(false);
  const [pruning, setPruning] = useState(false);
  const [refreshing] = useState(false);
  const detail = useResizeXRight(300, 240, 520);

  const filtered = images.filter((img) => {
    const matchFilter =
      filter === 'all' ||
      (filter === 'in-use' && img.inUse) ||
      (filter === 'unused' && !img.inUse);
    const matchSearch =
      !searchQuery ||
      img.repository.toLowerCase().includes(searchQuery.toLowerCase()) ||
      img.tag.toLowerCase().includes(searchQuery.toLowerCase());
    return matchFilter && matchSearch;
  });

  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortKey) {
      case 'repository':
        cmp = a.repository.localeCompare(b.repository);
        break;
      case 'tag':
        cmp = a.tag.localeCompare(b.tag);
        break;
      case 'size':
        cmp = a.sizeBytes - b.sizeBytes;
        break;
      case 'created':
        cmp = a.created.localeCompare(b.created);
        break;
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const selected = images.find((i) => i.id === selectedId) ?? null;
  const unused = images.filter((i) => !i.inUse);

  async function handlePrune() {
    setPruning(true);
    try {
      if (isTauri()) {
        await pruneImages();
        unused.forEach((img) => removeFromStore(img.id));
      } else {
        pruneUnused();
      }
    } finally {
      setPruning(false);
      setConfirmPrune(false);
    }
  }

  async function handleRemove(img: DockerImage) {
    if (!confirm(`Remove image ${img.repository}:${img.tag}?`)) return;
    try {
      if (isTauri()) await removeImage(img.id, true);
      removeFromStore(img.id);
      if (selectedId === img.id) selectImage(null);
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  const COLS = [
    { label: 'Repository', key: 'repository' as ImageSortKey, w: '30%' },
    { label: 'Tag', key: 'tag' as ImageSortKey, w: '12%' },
    { label: 'Size', key: 'size' as ImageSortKey, w: '10%' },
    { label: 'Created', key: 'created' as ImageSortKey, w: '12%' },
    { label: 'Status', key: null as ImageSortKey | null, w: '10%' },
    { label: 'ID', key: null as ImageSortKey | null, w: '12%' },
    { label: '', key: null as ImageSortKey | null, w: '80px' },
  ];

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ViewHeader
        title="Images"
        subtitle={`${images.length} images · ${totalSizeGB(images)} total`}
      />

      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <Button size="sm" onClick={() => setShowPullModal(true)}>
          <DownloadCloud className="mr-1 h-3.5 w-3.5" /> Pull
        </Button>
        {selected && (
          <Button size="sm" variant="outline" onClick={() => setShowPushModal(selected)}>
            <UploadCloud className="mr-1 h-3.5 w-3.5" /> Push
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setConfirmPrune(true)} disabled={unused.length === 0}>
          <Scissors className="mr-1 h-3.5 w-3.5" /> Prune unused ({unused.length})
        </Button>
        <Button size="sm" variant="outline" disabled={refreshing}>
          <RefreshCw className={`mr-1 h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </Button>
        <div className="mx-1 h-4 w-px bg-border" />
        {FILTERS.map((f) => (
          <Button
            key={f.id}
            size="sm"
            variant={filter === f.id ? 'default' : 'ghost'}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </Button>
        ))}
        <div className="ml-auto flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                {sortDir === 'asc' ? <ArrowUp className="mr-1 h-3.5 w-3.5" /> : <ArrowDown className="mr-1 h-3.5 w-3.5" />} Sort
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Sort by</DropdownMenuLabel>
              <DropdownMenuGroup>
                {SORTS.map((s) => (
                  <DropdownMenuItem
                    key={s.key}
                    onClick={() => {
                      setSort(s.key);
                    }}
                    className={sortKey === s.key ? 'bg-muted' : ''}
                  >
                    {s.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {COLS.map((col, i) => (
                  <TableHead
                    key={i}
                    style={{ width: col.w }}
                    className={col.key ? 'cursor-pointer select-none' : ''}
                    onClick={() => col.key && setSort(col.key)}
                  >
                    {col.label}
                    {col.key && sortKey === col.key && (
                      <span className="ml-1 text-xs">{sortDir === 'asc' ? '↑' : '↓'}</span>
                    )}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((img) => (
                <TableRow
                  key={img.id}
                  className={selectedId === img.id ? 'bg-muted' : ''}
                  onClick={() => selectImage(selectedId === img.id ? null : img.id)}
                >
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded border"
                        style={{ borderColor: `${repoColor(img.repository)}33` }}
                      >
                        <span className="font-mono text-[9px] font-bold" style={{ color: repoColor(img.repository) }}>
                          {img.repository.slice(0, 2).toUpperCase()}
                        </span>
                      </div>
                      <span className="font-mono text-[12px] font-medium text-foreground">
                        {img.repository}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="font-mono text-[10.5px]">
                      {img.tag}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-[11px]">{img.size}</span>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-[11px] text-muted-foreground">{img.created}</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={img.inUse ? 'default' : 'secondary'}>
                      {img.inUse ? 'in use' : 'unused'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-[10px] text-muted-foreground">{img.shortId}</span>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      <Button size="icon-sm" variant="ghost" title="Push" onClick={() => setShowPushModal(img)}>
                        <UploadCloud className="h-3 w-3" />
                      </Button>
                      <Button size="icon-sm" variant="ghost" className="text-destructive" title="Remove" onClick={() => void handleRemove(img)}>
                        ✕
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {sorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLS.length} className="text-center text-muted-foreground">
                    No images match the filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {selected && (
          <>
            <div
              ref={detail.handleRef}
              className="w-1 cursor-col-resize bg-border"
              onMouseDown={detail.onMouseDown}
            />
            <div className="flex w-[300px] shrink-0 flex-col overflow-hidden border-l border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <div className="font-mono text-[12.5px] font-semibold text-foreground">
                    {selected.repository}:{selected.tag}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{selected.shortId}</div>
                </div>
                <Button size="icon-sm" variant="ghost" onClick={() => selectImage(null)}>
                  ✕
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">
                <Badge variant={selected.inUse ? 'default' : 'secondary'}>{selected.inUse ? 'in use' : 'unused'}</Badge>
                <div className="mt-3.5">
                  <div className="mb-2 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Details
                  </div>
                  <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-[11.5px]">
                    <KVRow label="Repository" value={selected.repository} />
                    <KVRow label="Tag" value={selected.tag} />
                    <KVRow label="Size" value={selected.size} />
                    <KVRow label="Created" value={selected.created} />
                    <KVRow label="Architecture" value={selected.architecture} />
                    <KVRow label="OS" value={selected.os} />
                    <KVRow label="Digest" value={selected.digest?.slice(0, 20) + '…'} />
                  </div>
                </div>
                {selected.containers.length > 0 && (
                  <div className="mt-3.5">
                    <div className="mb-1.5 font-mono text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Used by
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {selected.containers.map((name) => (
                        <Badge key={name} variant="secondary" className="font-mono">
                          {name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-4 flex flex-col gap-1.5">
                  <Button className="w-full justify-center" variant="outline" onClick={() => setShowPushModal(selected)}>
                    <UploadCloud className="mr-1.5 h-3.5 w-3.5" /> Push
                  </Button>
                  <Button className="w-full justify-center" variant="destructive" onClick={() => void handleRemove(selected)}>
                    ✕ Remove
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {showPullModal && <PullModal onClose={() => setShowPullModal(false)} />}
      {showPushModal && <PushModal image={showPushModal} onClose={() => setShowPushModal(null)} />}
      {confirmPrune && (
        <Modal
          title="Prune unused images"
          onClose={() => setConfirmPrune(false)}
          width={400}
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirmPrune(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void handlePrune()} disabled={pruning}>
                {pruning ? (
                  <>
                    <Spinner size={13} /> Pruning…
                  </>
                ) : (
                  <>
                    <Scissors className="mr-1 h-3.5 w-3.5" /> Prune {unused.length} images
                  </>
                )}
              </Button>
            </>
          }
        >
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            This will remove{' '}
            <strong className="text-foreground">{unused.length} unused images</strong>, freeing up{' '}
            <strong className="text-foreground">{totalSizeGB(unused)}</strong> of disk space.
          </p>
        </Modal>
      )}
    </div>
  );
}

function PullModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('latest');
  const [selected, setSelected] = useState('');
  const [pulling, setPulling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const imageName = selected || query;
  const POPULAR = [
    { name: 'nginx', tag: 'alpine', desc: 'Web server' },
    { name: 'postgres', tag: '15', desc: 'Database' },
    { name: 'redis', tag: '7-alpine', desc: 'Cache' },
    { name: 'node', tag: '20-slim', desc: 'Node.js' },
    { name: 'python', tag: '3.11', desc: 'Python' },
    { name: 'alpine', tag: 'latest', desc: 'Minimal Linux' },
    { name: 'ubuntu', tag: '22.04', desc: 'Ubuntu' },
    { name: 'mysql', tag: '8.0', desc: 'MySQL' },
  ];
  const filtered = POPULAR.filter((p) => !query || p.name.startsWith(query.toLowerCase()));

  async function handlePull() {
    if (!imageName.trim()) return;
    setPulling(true);
    setProgress(0);
    setError('');
    const t = tag.trim() || 'latest';

    if (isTauri()) {
      try {
        let p = 0;
        const stop = await pullImageStream(imageName.trim(), t, (chunk) => {
          if (chunk.done) {
            setProgress(100);
            setDone(true);
            setPulling(false);
            stop();
            return;
          }
          if (chunk.total && chunk.current) p = (chunk.current / chunk.total) * 100;
          else p = Math.min(p + 4, 90);
          setProgress(p);
          setStep(chunk.status || 'Downloading…');
        });
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : String(e));
        setPulling(false);
      }
    } else {
      const steps = ['Resolving…', 'Downloading layers…', 'Verifying…', 'Extracting…', 'Done'];
      let p = 0;
      const iv = setInterval(() => {
        p += Math.random() * 14 + 3;
        setProgress(Math.min(p, 100));
        setStep(steps[Math.floor((Math.min(p, 99) / 100) * steps.length)]);
        if (p >= 100) {
          clearInterval(iv);
          setDone(true);
          setPulling(false);
        }
      }, 140);
    }
  }

  return (
    <Modal
      title="Pull image"
      onClose={onClose}
      width={480}
      footer={
        done ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void handlePull()} disabled={!imageName.trim() || pulling}>
              {pulling ? (
                <>
                  <Spinner size={13} /> Pulling…
                </>
              ) : (
                <>
                  <DownloadCloud className="mr-1 h-3.5 w-3.5" /> Pull
                </>
              )}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="py-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted text-foreground">
            ✓
          </div>
          <div className="text-[14px] font-semibold text-foreground">Pull complete</div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            {imageName}:{tag}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="flex gap-2">
            <Input
              className="flex-1 font-mono"
              placeholder="Image name…"
              value={query}
              autoFocus
              onChange={(e) => {
                setQuery(e.target.value);
                setSelected('');
              }}
            />
            <Input className="w-20 font-mono" placeholder="tag" value={tag} onChange={(e) => setTag(e.target.value)} />
          </div>
          <div className="flex max-h-[200px] flex-col gap-1 overflow-y-auto">
            {filtered.map((img) => (
              <button
                key={img.name}
                onClick={() => {
                  setSelected(img.name);
                  setQuery(img.name);
                }}
                className={`flex w-full items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-left ${
                  selected === img.name ? 'border-foreground/30 bg-muted text-foreground' : 'border-border bg-muted/40 text-foreground'
                }`}
              >
                <span className="flex-1 font-mono text-[12px]">
                  {img.name}
                  <span className="text-muted-foreground">:{img.tag}</span>
                </span>
                <span className="text-[11px] text-muted-foreground">{img.desc}</span>
                {selected === img.name && <span>✓</span>}
              </button>
            ))}
          </div>
          {(pulling || progress > 0) && (
            <div className="rounded-md border border-border bg-muted p-3">
              <div className="mb-1.5 flex justify-between">
                <span className="font-mono text-[11px] text-muted-foreground">{step}</span>
                <span className="font-mono text-[11px] text-foreground">{Math.round(progress)}%</span>
              </div>
              <Progress value={progress} />
              <div className="mt-1.5 font-mono text-[10px] text-muted-foreground">
                {imageName}:{tag}
              </div>
            </div>
          )}
          {error && <div className="text-[11.5px] text-destructive">{error}</div>}
        </div>
      )}
    </Modal>
  );
}

function PushModal({ image, onClose }: { image: DockerImage; onClose: () => void }) {
  const [registry, setRegistry] = useState('docker.io');
  const [tag, setTag] = useState(image.tag);
  const [pushing, setPushing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);

  function handlePush() {
    setPushing(true);
    let p = 0;
    const iv = setInterval(() => {
      p += Math.random() * 10 + 5;
      setProgress(Math.min(p, 100));
      if (p >= 100) {
        clearInterval(iv);
        setDone(true);
        setPushing(false);
      }
    }, 180);
  }

  return (
    <Modal
      title={`Push ${image.repository}:${image.tag}`}
      onClose={onClose}
      width={440}
      footer={
        done ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handlePush} disabled={pushing}>
              {pushing ? (
                <>
                  <Spinner size={13} /> Pushing…
                </>
              ) : (
                <>
                  <UploadCloud className="mr-1 h-3.5 w-3.5" /> Push
                </>
              )}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="py-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-foreground">
            ✓
          </div>
          <div className="text-[14px] font-semibold text-foreground">Push complete</div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            {registry}/{image.repository}:{tag}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <Field label="Registry">
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={registry}
              onChange={(e) => setRegistry(e.target.value)}
            >
              <option value="docker.io">Docker Hub (docker.io)</option>
              <option value="ghcr.io">GitHub Container Registry (ghcr.io)</option>
              <option value="custom">Custom…</option>
            </select>
          </Field>
          <Field label="Tag">
            <Input className="font-mono" value={tag} onChange={(e) => setTag(e.target.value)} />
          </Field>
          <div className="rounded-md border border-border bg-muted p-3">
            <div className="mb-1 font-mono text-[9.5px] uppercase text-muted-foreground">Destination</div>
            <div className="font-mono text-[12px] text-foreground">
              {registry}/{image.repository}:{tag}
            </div>
          </div>
          {pushing && (
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-mono text-[11px] text-muted-foreground">Pushing layers…</span>
                <span className="font-mono text-[11px] text-foreground">{Math.round(progress)}%</span>
              </div>
              <Progress value={progress} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}