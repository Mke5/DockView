import { create } from 'zustand';
import { SettingsSection, DockviewSettings, KeyBinding } from './types';

const STORAGE_KEY = 'dock.settings.v1';

const DEFAULT_SETTINGS: DockviewSettings = {
  theme: 'dark',
  startOnLogin: false,
  minimizeToTray: true,
  showSystemTray: true,
  notificationsEnabled: true,
  dockerHost: 'unix:///var/run/docker.sock',
  loggingDriver: 'json-file',
  logMaxSize: '10m',
  logMaxFiles: 3,
  dnsServer: '8.8.8.8',
};

const DEFAULT_KEYBINDINGS: KeyBinding[] = [
  { id: 'kb-1', action: 'Focus search', shortcut: 'Ctrl+K', category: 'Global' },
  { id: 'kb-2', action: 'Cycle to next view', shortcut: 'Ctrl+/', category: 'Navigation' },
  { id: 'kb-3', action: 'Containers', shortcut: 'Ctrl+1', category: 'Navigation' },
  { id: 'kb-4', action: 'Images', shortcut: 'Ctrl+2', category: 'Navigation' },
  { id: 'kb-5', action: 'Volumes', shortcut: 'Ctrl+3', category: 'Navigation' },
  { id: 'kb-6', action: 'Networks', shortcut: 'Ctrl+4', category: 'Navigation' },
  { id: 'kb-7', action: 'Compose', shortcut: 'Ctrl+5', category: 'Navigation' },
  { id: 'kb-8', action: 'Builds', shortcut: 'Ctrl+6', category: 'Navigation' },
  { id: 'kb-9', action: 'Registry', shortcut: 'Ctrl+7', category: 'Navigation' },
  { id: 'kb-10', action: 'Logs', shortcut: 'Ctrl+8', category: 'Navigation' },
  { id: 'kb-11', action: 'Terminal', shortcut: 'Ctrl+9', category: 'Navigation' },
  { id: 'kb-12', action: 'Settings', shortcut: 'Ctrl+,', category: 'Navigation' },
  { id: 'kb-13', action: 'Refresh Docker data', shortcut: 'Ctrl+R', category: 'Actions' },
  { id: 'kb-14', action: 'Close panel or dialog', shortcut: 'Esc', category: 'Global' },
];

function loadPersistedSettings(): DockviewSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    (Object.keys(DEFAULT_SETTINGS) as (keyof DockviewSettings)[]).forEach((key) => {
      if (key in parsed && typeof parsed[key] === typeof DEFAULT_SETTINGS[key]) {
        merged[key] = parsed[key];
      }
    });
    return merged as unknown as DockviewSettings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function persistSettings(settings: DockviewSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode / tests) — settings still work in memory.
  }
}

interface SettingsState {
  activeSection: SettingsSection;
  settings: DockviewSettings;
  dirty: boolean;
  keybindings: KeyBinding[];
  setSection: (section: SettingsSection) => void;
  updateSetting: <K extends keyof DockviewSettings>(
    key: K,
    value: DockviewSettings[K]
  ) => void;
  resetSection: (section: SettingsSection) => void;
  updateKeybinding: (id: string, shortcut: string) => void;
  save: () => void;
}

const SECTION_KEYS: Record<SettingsSection, (keyof DockviewSettings)[]> = {
  general: [
    'theme',
    'startOnLogin',
    'minimizeToTray',
    'showSystemTray',
    'notificationsEnabled',
  ],
  engine: [
    'dockerHost',
    'loggingDriver',
    'logMaxSize',
    'logMaxFiles',
  ],
  resources: [],
  network: ['dnsServer'],
  keybindings: [],
  about: [],
};

export const useSettingsStore = create<SettingsState>((set) => ({
  activeSection: 'general',
  settings: loadPersistedSettings(),
  dirty: false,
  keybindings: DEFAULT_KEYBINDINGS,
  setSection: (section) => set({ activeSection: section }),
  updateSetting: (key, value) =>
    set((state) => {
      const settings = { ...state.settings, [key]: value };
      persistSettings(settings);
      return { settings, dirty: true };
    }),
  resetSection: (section) =>
    set((state) => {
      const keys = SECTION_KEYS[section];
      if (!keys || keys.length === 0) return state;
      const patch: Partial<DockviewSettings> = {};
      keys.forEach((k) => {
        Object.assign(patch, { [k]: DEFAULT_SETTINGS[k] });
      });
      const settings = { ...state.settings, ...patch };
      persistSettings(settings);
      return { settings, dirty: true };
    }),
  updateKeybinding: (id, shortcut) =>
    set((state) => ({
      keybindings: state.keybindings.map((kb) =>
        kb.id === id ? { ...kb, shortcut } : kb
      ),
      dirty: true,
    })),
  save: () =>
    set((state) => {
      persistSettings(state.settings);
      return { dirty: false };
    }),
}));

export { DEFAULT_SETTINGS };
