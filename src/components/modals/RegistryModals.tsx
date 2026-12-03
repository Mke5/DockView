import { useState } from 'react';
import { Modal, ModalField, ModalInput } from '../Modal';
import { Button } from '@/components/ui/button';
import { RegistryAccount, RegistryRepo, RegistryType } from '../../store';
import { Layers, Shield, Globe, Terminal, Box, Cloud, CheckCircle2 } from 'lucide-react';

export function AddRegistryModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (acc: {
    name: string;
    namespace: string;
    type?: RegistryType;
  }) => void;
}) {
  const [name, setName] = useState('');
  const [namespace, setNamespace] = useState('');
  const [type, setType] = useState<RegistryType>('dockerhub');

  return (
    <Modal title="Add Registry Node" onClose={onClose}>
      <div className="space-y-6">
        <ModalField
          label="Provider Endpoint"
          description="Select the registry host service"
        >
          <div className="grid grid-cols-2 gap-2">
            {[
              {
                id: 'dockerhub',
                label: 'Docker Hub',
                icon: <Cloud size={16} />,
              },
              { id: 'ghcr', label: 'GitHub CR', icon: <Box size={16} /> },
              { id: 'ecr', label: 'AWS ECR', icon: <Layers size={16} /> },
              {
                id: 'custom',
                label: 'Self-Hosted',
                icon: <Terminal size={16} />,
              },
            ].map((t) => (
              <Button
                key={t.id}
                variant={type === t.id ? 'default' : 'outline'}
                className="flex items-center gap-2 text-[13px]"
                onClick={() => setType(t.id as RegistryType)}
              >
                {t.icon}
                {t.label}
              </Button>
            ))}
          </div>
        </ModalField>

        <ModalField
          label="Display Name"
          description="Internal identifier for this node"
        >
          <ModalInput
            value={name}
            onChange={setName}
            placeholder="e.g. Production Cluster"
            autoFocus
          />
        </ModalField>

        <ModalField
          label="Namespace / Organization"
          description="Your primary scope on this registry"
        >
          <ModalInput
            value={namespace}
            onChange={setNamespace}
            placeholder="e.g. acme-corp"
            mono
          />
        </ModalField>

        <div className="pt-4 flex gap-3">
          <Button
            variant="secondary"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={() => {
              onAdd({ name, namespace, type });
              onClose();
            }}
            disabled={!name || !namespace}
          >
            Authorize Node
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function PushImageModal({
  onClose,
  accounts,
  onPushed,
}: {
  onClose: () => void;
  accounts: RegistryAccount[];
  onPushed: (accountId: string, repo: { name: string }) => void;
}) {
  const [selectedAcc, setSelectedAcc] = useState(accounts[0]?.id || '');
  const [imageName, setImageName] = useState('');

  return (
    <Modal title="Push Image To Registry" onClose={onClose}>
      <div className="space-y-6">
        <ModalField
          label="Target Node"
          description="Registry where the image will be stored"
        >
          <div className="space-y-2">
            {accounts.map((acc) => (
              <Button
                key={acc.id}
                variant={selectedAcc === acc.id ? 'default' : 'outline'}
                className="w-full justify-between px-4 py-3"
                onClick={() => setSelectedAcc(acc.id)}
              >
                <div className="flex items-center gap-3">
                  <Cloud size={18} />
                  <span className="text-[14px] font-bold">{acc.name}</span>
                </div>
                {selectedAcc === acc.id && <CheckCircle2 size={16} />}
              </Button>
            ))}
          </div>
        </ModalField>

        <ModalField
          label="Repository Name"
          description="Final path in the registry"
        >
          <ModalInput
            value={imageName}
            onChange={setImageName}
            placeholder="e.g. web-api"
            mono
          />
        </ModalField>

        <div className="p-4 rounded-xl bg-muted border border-border flex gap-3">
          <Shield size={18} className="text-foreground shrink-0" />
          <p className="text-[12px] text-muted-foreground leading-relaxed">
            Ensure you have the required permissions to push to this namespace.
            Deployment tags will be requested in the next step.
          </p>
        </div>

        <div className="pt-4 flex gap-3">
          <Button
            variant="secondary"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={() => {
              onPushed(selectedAcc, { name: imageName });
              onClose();
            }}
            disabled={!selectedAcc || !imageName}
          >
            Initiate Push
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function PullImageModal({
  onClose,
  repo,
  account,
}: {
  onClose: () => void;
  repo: RegistryRepo;
  account: RegistryAccount;
}) {
  const [selectedTag, setSelectedTag] = useState(
    repo.tags[0]?.name || 'latest'
  );

  return (
    <Modal title="Pull From Registry" onClose={onClose}>
      <div className="space-y-6">
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-muted border border-border">
          <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center text-muted-foreground border border-border shadow-sm rotate-2">
            <Box size={26} />
          </div>
          <div>
            <h3 className="text-[16px] font-black text-foreground uppercase tracking-tight leading-none">
              {repo.name}
            </h3>
            <span className="text-[12px] font-mono text-muted-foreground mt-2 inline-block leading-none">
              {account.namespace}
            </span>
          </div>
        </div>

        <ModalField
          label="Version Mapping"
          description="Select the specific image tag to pull"
        >
          <div className="grid grid-cols-1 gap-2">
            {repo.tags.map((tag) => (
              <Button
                key={tag.name}
                variant={selectedTag === tag.name ? 'default' : 'outline'}
                className="w-full justify-between px-4 py-3"
                onClick={() => setSelectedTag(tag.name)}
              >
                <span className="font-mono text-[14px] font-bold">{tag.name}</span>
                <span className="font-mono text-[12px] text-muted-foreground">{tag.size}</span>
              </Button>
            ))}
          </div>
        </ModalField>

        <div className="pt-4 flex gap-3">
          <Button
            variant="secondary"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={onClose}
          >
            Pull Local
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function CreateRepoModal({
  onClose,
  account,
  onCreated,
}: {
  onClose: () => void;
  account: RegistryAccount;
  onCreated: (repo: { name: string; isPrivate: boolean }) => void;
}) {
  const [name, setName] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);

  return (
    <Modal title="Initialize Repository" onClose={onClose}>
      <div className="space-y-6">
        <div className="p-4 rounded-xl bg-muted border border-border flex gap-3">
          <Cloud size={18} className="text-foreground shrink-0" />
          <div className="space-y-1">
            <p className="text-[12px] font-black text-foreground uppercase tracking-widest">
              Scoped to
            </p>
            <p className="text-[14px] font-bold text-foreground leading-none">
              {account.name} / {account.namespace}
            </p>
          </div>
        </div>

        <ModalField
          label="Repository Slug"
          description="Final URI segment for the container artifact"
        >
          <ModalInput
            value={name}
            onChange={setName}
            placeholder="e.g. core-engine"
            mono
            autoFocus
          />
        </ModalField>

        <ModalField
          label="Visibility Architecture"
          description="Configure manifest accessibility scope"
        >
          <div className="flex gap-2">
            <Button
              variant={isPrivate ? 'default' : 'outline'}
              className="flex-1 gap-2"
              onClick={() => setIsPrivate(true)}
            >
              <Shield size={16} /> Private
            </Button>
            <Button
              variant={!isPrivate ? 'default' : 'outline'}
              className="flex-1 gap-2"
              onClick={() => setIsPrivate(false)}
            >
              <Globe size={16} /> Public
            </Button>
          </div>
        </ModalField>

        <div className="pt-4 flex gap-3">
          <Button
            variant="secondary"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            className="flex-1 h-11 text-[12px] font-black uppercase tracking-widest"
            disabled={!name}
            onClick={() => onCreated({ name, isPrivate })}
          >
            Initialize
          </Button>
        </div>
      </div>
    </Modal>
  );
}
