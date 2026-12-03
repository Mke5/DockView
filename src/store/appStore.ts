// stores/appStore.ts
import { create } from 'zustand';
import { ViewSection, SystemResources } from './types';

interface AppState {
  activeView: ViewSection;
  searchQuery: string;
  engineRunning: boolean;
  dockerContext: string;
  sidebarCollapsed: boolean;
  resources: SystemResources;
  terminalTargetContainerId: string | null;
  logsTargetContainerId: string | null;
  setActiveView: (view: ViewSection) => void;
  setSearchQuery: (q: string) => void;
  setEngineRunning: (v: boolean) => void;
  setDockerContext: (v: string) => void;
  setSidebarCollapsed: (v: boolean) => void;
  setResources: (r: Partial<SystemResources>) => void;
  setTerminalTargetContainerId: (id: string | null) => void;
  setLogsTargetContainerId: (id: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeView: 'containers',
  searchQuery: '',
  engineRunning: true,
  dockerContext: 'default',
  sidebarCollapsed: false,
  resources: { cpu: 34, memUsed: 3.7, memTotal: 6.4, disk: 12.4 },
  terminalTargetContainerId: null,
  logsTargetContainerId: null,
  setActiveView: (view) => set({ activeView: view }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setEngineRunning: (v) => set({ engineRunning: v }),
  setDockerContext: (v) => set({ dockerContext: v }),
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  setResources: (r) =>
    set((state) => ({ resources: { ...state.resources, ...r } })),
  setTerminalTargetContainerId: (id) => set({ terminalTargetContainerId: id }),
  setLogsTargetContainerId: (id) => set({ logsTargetContainerId: id }),
}));
