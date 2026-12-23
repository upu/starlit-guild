const key = "starlit-guild-adventure-power-saving";
const listeners = new Set<() => void>();
let temporary: boolean | undefined;

export function powerSaving() {
  if (temporary !== undefined) return temporary;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function setPowerSaving(enabled: boolean) {
  try {
    localStorage.setItem(key, enabled ? "1" : "0");
    temporary = undefined;
  } catch {
    temporary = enabled;
  }
  notify();
}

function notify() {
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === key || event.key === null) notify();
}

export function watchPowerSaving(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

export function adventureFpsLimit() {
  return powerSaving() ? 30 : 0;
}
