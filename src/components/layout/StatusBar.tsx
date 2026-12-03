import { useEffect, useState } from 'react';
import { useAppStore } from '../../store';
import { dockerSystemInfo } from '../../backend/docker';
import { isTauri } from '../../backend/utils';

export default function StatusBar() {
  const { engineRunning, dockerContext } = useAppStore();
  const [serverVersion, setServerVersion] = useState('—');
  const [apiVersion, setApiVersion] = useState('v1.46');

  useEffect(() => {
    if (!isTauri() || !engineRunning) return;
    dockerSystemInfo()
      .then((i) => {
        setServerVersion(i.serverVersion || i.dockerVersion || '—');
        setApiVersion(i.apiVersion || 'v1.46');
      })
      .catch(() => {});
  }, [engineRunning]);

  return (
    <div className="flex h-[var(--statusbar-h)] shrink-0 items-center gap-4 border-t border-border bg-card px-3.5">
      <StatusItem>
        <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${engineRunning ? 'bg-emerald-500' : 'bg-destructive'}`} />
        Engine {engineRunning ? 'running' : 'stopped'}
      </StatusItem>
      <StatusItem label="Context">{dockerContext}</StatusItem>
      <StatusItem label="API">{apiVersion}</StatusItem>
      {serverVersion !== '—' && <StatusItem label="Docker">{serverVersion}</StatusItem>}
      <div className="ml-auto">
        <StatusItem label="Runtime">runc</StatusItem>
      </div>
    </div>
  );
}

function StatusItem({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center font-mono text-[12.5px] text-muted-foreground">
      {label && <span className="mr-1 text-muted-foreground">{label}:</span>}
      <span className="text-foreground/80">{children}</span>
    </span>
  );
}
