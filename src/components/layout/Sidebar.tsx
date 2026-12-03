import { Button } from '@/components/ui/button';
import { Archive, Box, Database, FileText, Hammer, ImageIcon, Layers, Settings, Share2, Terminal } from 'lucide-react';
import { useAppStore, useContainerStore, useImageStore, useVolumeStore, useNetworkStore, useComposeStore, useBuildStore, ViewSection } from '../../store';
import { useResizeX } from '../shared/useResize';

const NAV_SECTIONS = [
  { label: 'Resources', items: [
    { id: 'containers' as ViewSection, label: 'Containers', icon: Box },
    { id: 'images' as ViewSection, label: 'Images', icon: ImageIcon },
    { id: 'volumes' as ViewSection, label: 'Volumes', icon: Database },
    { id: 'networks' as ViewSection, label: 'Networks', icon: Share2 },
  ]},
  { label: 'Dev', items: [
    { id: 'compose' as ViewSection, label: 'Compose', icon: Layers },
    { id: 'builds' as ViewSection, label: 'Builds', icon: Hammer },
    { id: 'registry' as ViewSection, label: 'Registry', icon: Archive },
  ]},
  { label: 'System', items: [
    { id: 'logs' as ViewSection, label: 'Logs', icon: FileText },
    { id: 'terminal' as ViewSection, label: 'Terminal', icon: Terminal },
    { id: 'settings' as ViewSection, label: 'Settings', icon: Settings },
  ]},
];

export default function Sidebar() {
  const { activeView, setActiveView, resources } = useAppStore();
  const containers = useContainerStore((s) => s.containers);
  const images = useImageStore((s) => s.images);
  const volumes = useVolumeStore((s) => s.volumes);
  const networks = useNetworkStore((s) => s.networks);
  const stacks = useComposeStore((s) => s.stacks);
  const builds = useBuildStore((s) => s.builds);

  const { width, handleRef, onMouseDown } = useResizeX(240, 200, 340);

  const runningContainers = containers.filter((c) => c.status === 'running').length;
  const failedBuilds = builds.filter((b) => b.status === 'failed').length;
  const buildingBuilds = builds.filter((b) => b.status === 'building').length;

  function getBadge(id: ViewSection): { text: string; color?: string } | null {
    switch (id) {
      case 'containers': return runningContainers > 0 ? { text: `${runningContainers}`, color: 'var(--green)' } : containers.length > 0 ? { text: `${containers.length}` } : null;
      case 'images': return images.length > 0 ? { text: `${images.length}` } : null;
      case 'volumes': return volumes.length > 0 ? { text: `${volumes.length}` } : null;
      case 'networks': return networks.filter((n) => !n.isDefault).length > 0 ? { text: `${networks.filter((n) => !n.isDefault).length}` } : null;
      case 'compose': return stacks.length > 0 ? { text: `${stacks.length}` } : null;
      case 'builds':
        if (buildingBuilds > 0) return { text: `${buildingBuilds}`, color: 'var(--blue)' };
        if (failedBuilds > 0) return { text: `${failedBuilds}`, color: 'var(--red)' };
        return builds.length > 0 ? { text: `${builds.length}` } : null;
      default: return null;
    }
  }

  return (
    <div className="flex shrink-0">
      <div className="flex shrink-0 flex-col overflow-hidden border-r border-border bg-card" style={{ width }}>
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {NAV_SECTIONS.map((section, si) => (
            <div key={section.label} className="mb-1">
              {si > 0 && <div className="mx-1 my-1.5 h-px bg-border" />}
              <div className="px-2 py-1 font-mono text-[11.5px] font-semibold uppercase tracking-wider text-muted-foreground">{section.label}</div>
              {section.items.map((item) => {
                const active = activeView === item.id;
                const badge = getBadge(item.id);
                const Icon = item.icon;
                return (
                  <Button key={item.id} variant={active ? 'secondary' : 'ghost'} size="sm" className={`w-full justify-start gap-2 px-2 py-1.5 text-[14.5px] ${active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'}`} onClick={() => setActiveView(item.id)}>
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {badge && <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11.5px]" style={{ color: badge.color ?? 'var(--text-2)' }}>{badge.text}</span>}
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                  </Button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-border px-3 py-1.5">
          <ShortcutBadge keys="Ctrl+K" label="Search" />
          <ShortcutBadge keys="Ctrl+/" label="Cycle view" />
        </div>

        <div className="shrink-0 border-t border-border p-2.5">
          <ResourceBar label="CPU" value={resources.cpu} color="var(--blue)" unit="%" />
          <ResourceBar label="MEM" value={(resources.memUsed / resources.memTotal) * 100} color="var(--purple)" unit={`${resources.memUsed}/${resources.memTotal}G`} />
          <ResourceBar label="DISK" value={0} color="var(--amber)" unit={`${resources.disk}G used`} showBar={false} />
          <div className="my-2 h-px bg-border" />
          <Button variant="ghost" size="sm" className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left hover:bg-muted" onClick={() => setActiveView('settings')}>
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-violet-500">
              <span className="font-mono text-[11px] font-bold text-white">MK</span>
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="truncate text-[13.5px] font-medium text-foreground">mke5</div>
              <div className="truncate font-mono text-[11px] text-muted-foreground">Docker Hub · Free</div>
            </div>
          </Button>
        </div>
      </div>
      <div ref={handleRef} className="w-1 shrink-0 cursor-col-resize bg-border" onMouseDown={onMouseDown} />
    </div>
  );
}

function ShortcutBadge({ keys, label }: { keys: string; label: string }) {
  return (
    <div className="flex items-center gap-1 text-[11.5px] text-muted-foreground">
      <kbd className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10.5px] text-muted-foreground">{keys}</kbd>
      <span>{label}</span>
    </div>
  );
}

function ResourceBar({ label, value, color, unit, showBar = true }: { label: string; value: number; color: string; unit: string; showBar?: boolean }) {
  return (
    <div className="mb-1.5">
      <div className="mb-1 flex justify-between">
        <span className="font-mono text-[12px] tracking-wider text-muted-foreground">{label}</span>
        <span className="font-mono text-[12px] text-muted-foreground">{unit}</span>
      </div>
      {showBar && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, value)}%`, background: color }} />
        </div>
      )}
    </div>
  );
}
