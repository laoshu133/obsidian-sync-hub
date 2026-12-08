export function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function pollDelay(pollAfter: number, realtimeConnected: boolean, hidden: boolean) {
  if (hidden) return Math.max(pollAfter, 5 * 60_000);
  return realtimeConnected ? Math.max(pollAfter, 60_000) : pollAfter;
}
