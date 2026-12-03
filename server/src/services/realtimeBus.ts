import { EventEmitter } from 'events';

export type SyncDomain =
  | 'diningHalls'
  | 'staff'
  | 'students'
  | 'menus'
  | 'schedules'
  | 'notifications'
  | 'feedbacks'
  | 'waste'
  | 'calendar'
  | 'attendance'
  | 'polls'
  | 'forecasts'
  | 'suggestions';

export interface RealtimeSyncEvent {
  domain: SyncDomain;
  action: 'created' | 'updated' | 'deleted' | 'synced';
  timestamp: string;
  meta?: Record<string, unknown>;
}

class RealtimeSyncBus extends EventEmitter {
  broadcast(
    domain: SyncDomain,
    action: RealtimeSyncEvent['action'] = 'updated',
    meta?: Record<string, unknown>
  ): void {
    const payload: RealtimeSyncEvent = {
      domain,
      action,
      timestamp: new Date().toISOString(),
      meta,
    };
    this.emit('sync', payload);
  }
}

export const realtimeBus = new RealtimeSyncBus();
realtimeBus.setMaxListeners(200);
