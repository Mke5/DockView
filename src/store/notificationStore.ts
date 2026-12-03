import { create } from 'zustand';
import { toast } from 'sonner';
import { useSettingsStore } from './settingsStore';
import type { ViewSection } from './types';

export interface AppNotification {
  id: number;
  type: 'info' | 'success' | 'warn' | 'error';
  text: string;
  ts: number;
  read: boolean;
  /** View the notification relates to, so clicking it can navigate there. */
  view?: ViewSection;
}

export interface NotifyOptions {
  view?: ViewSection;
  /** Set to false for background chatter that should stay out of the toast stack. */
  toast?: boolean;
}

const MAX_NOTIFICATIONS = 50;
const STORAGE_KEY = 'dock.notifications.v1';
const DEDUPE_MS = 2500;

function loadNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((n): n is AppNotification => {
        if (!n || typeof n !== 'object') return false;
        const candidate = n as Record<string, unknown>;
        return (
          typeof candidate.id === 'number' &&
          typeof candidate.text === 'string' &&
          typeof candidate.ts === 'number' &&
          typeof candidate.read === 'boolean' &&
          ['info', 'success', 'warn', 'error'].includes(
            candidate.type as string
          )
        );
      })
      .slice(0, MAX_NOTIFICATIONS);
  } catch {
    return [];
  }
}

function persist(notifications: AppNotification[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  } catch {
    // Storage unavailable — keep working in memory.
  }
}

const initialNotifications = loadNotifications();
let nextId =
  initialNotifications.reduce((max, n) => Math.max(max, n.id), 0) + 1;

interface NotificationState {
  notifications: AppNotification[];
  add: (
    type: AppNotification['type'],
    text: string,
    options?: NotifyOptions
  ) => void;
  markRead: (id: number) => void;
  remove: (id: number) => void;
  clearAll: () => void;
  markAllRead: () => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: initialNotifications,
  add: (type, text, options) => {
    const { notifications } = get();
    const now = Date.now();

    // Docker emits both `die` and `stop` for a single stop — collapse them.
    const duplicate = notifications.some(
      (n) => n.text === text && now - n.ts < DEDUPE_MS
    );
    if (duplicate) return;

    const notification: AppNotification = {
      id: nextId++,
      type,
      text,
      ts: now,
      read: false,
      view: options?.view,
    };
    const next = [notification, ...notifications].slice(0, MAX_NOTIFICATIONS);
    set({ notifications: next });
    persist(next);

    if (
      options?.toast !== false &&
      useSettingsStore.getState().settings.notificationsEnabled
    ) {
      const emit = {
        success: toast.success,
        error: toast.error,
        warn: toast.warning,
        info: toast.info,
      }[type];
      emit(text);
    }
  },
  markRead: (id) =>
    set((state) => {
      const next = state.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      );
      persist(next);
      return { notifications: next };
    }),
  remove: (id) =>
    set((state) => {
      const next = state.notifications.filter((n) => n.id !== id);
      persist(next);
      return { notifications: next };
    }),
  clearAll: () => {
    persist([]);
    set({ notifications: [] });
  },
  markAllRead: () =>
    set((state) => {
      const next = state.notifications.map((n) => ({ ...n, read: true }));
      persist(next);
      return { notifications: next };
    }),
}));
