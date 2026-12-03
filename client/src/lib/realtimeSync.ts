"use client";

import { useEffect, useRef } from "react";
import { getApiBaseUrl } from "../app/student/menu/menuSyncHelper";

export type SyncDomain =
  | "diningHalls"
  | "staff"
  | "students"
  | "menus"
  | "schedules"
  | "notifications"
  | "feedbacks"
  | "waste"
  | "calendar"
  | "attendance"
  | "polls"
  | "forecasts"
  | "suggestions";

export interface RealtimeSyncEvent {
  domain: SyncDomain;
  action: "created" | "updated" | "deleted" | "synced";
  timestamp: string;
  meta?: Record<string, unknown>;
}

interface ListenerEntry {
  domains: SyncDomain[] | "*";
  callback: (event: RealtimeSyncEvent) => void;
}

const listeners = new Set<ListenerEntry>();
let sharedEventSource: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function notifyAll(event: RealtimeSyncEvent): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("lpu_realtime_sync", { detail: event }));
  }
  for (const entry of Array.from(listeners)) {
    if (entry.domains === "*" || entry.domains.includes(event.domain)) {
      try {
        entry.callback(event);
      } catch {
        // isolate individual listener errors
      }
    }
  }
}

function ensureEventSourceConnected(): void {
  if (typeof window === "undefined" || typeof EventSource === "undefined") return;
  if (sharedEventSource && sharedEventSource.readyState !== EventSource.CLOSED) {
    return;
  }

  try {
    const streamUrl = `${getApiBaseUrl()}/events/stream`;
    const es = new EventSource(streamUrl);
    sharedEventSource = es;

    es.addEventListener("sync", (rawEvent: MessageEvent) => {
      try {
        const parsed = JSON.parse(String(rawEvent.data || "{}")) as RealtimeSyncEvent;
        if (parsed && parsed.domain) {
          notifyAll(parsed);
        }
      } catch {
        // ignore malformed SSE payloads
      }
    });

    es.onerror = () => {
      if (sharedEventSource) {
        sharedEventSource.close();
        sharedEventSource = null;
      }
      if (listeners.size > 0 && !reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          ensureEventSourceConnected();
        }, 4000);
      }
    };
  } catch {
    // ignore EventSource errors when offline
  }
}

export function subscribeRealtimeSync(
  domains: SyncDomain[] | "*",
  callback: (event: RealtimeSyncEvent) => void
): () => void {
  const entry: ListenerEntry = { domains, callback };
  listeners.add(entry);
  ensureEventSourceConnected();

  return () => {
    listeners.delete(entry);
    if (listeners.size === 0) {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (sharedEventSource) {
        sharedEventSource.close();
        sharedEventSource = null;
      }
    }
  };
}

export function useRealtimeSync(
  domains: SyncDomain[] | "*",
  onEvent: (event: RealtimeSyncEvent) => void,
  debounceMs = 180
): void {
  const callbackRef = useRef(onEvent);
  const domainsKey = domains === "*" ? "*" : domains.join(",");

  useEffect(() => {
    callbackRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const targetDomains: SyncDomain[] | "*" =
      domainsKey === "*" ? "*" : (domainsKey.split(",").filter(Boolean) as SyncDomain[]);
    let timer: ReturnType<typeof setTimeout> | null = null;

    const unsubscribe = subscribeRealtimeSync(targetDomains, (ev) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        callbackRef.current(ev);
      }, debounceMs);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [domainsKey, debounceMs]);
}
