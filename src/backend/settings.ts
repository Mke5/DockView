import { invoke } from '@tauri-apps/api/core';
import { isTauri } from './utils';

/**
 * Native OS integration for settings that live outside the webview.
 * All functions are no-ops in the browser build.
 */

export async function setAutostart(enabled: boolean): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_autostart', { enabled });
}

export async function getAutostart(): Promise<boolean> {
  if (!isTauri()) return false;
  return invoke<boolean>('get_autostart');
}

export async function setMinimizeToTray(enabled: boolean): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_minimize_to_tray', { enabled });
}

export async function setTrayVisible(visible: boolean): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_tray_visible', { visible });
}
