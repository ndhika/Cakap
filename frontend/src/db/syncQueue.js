import { db } from './dexie.js';
export { createLocalMeta } from '../services/api.js';

export const SYNC_QUEUE_UPDATED_EVENT = 'cakap:sync-queue-updated';

export function notifySyncQueueUpdated() {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent(SYNC_QUEUE_UPDATED_EVENT));
  }
}

export async function enqueueSyncItem(
  { entityType, entityUuid, action = 'CREATE', payload },
  dexieDb = db,
) {
  const queueId = await dexieDb.sync_queue.add({
    entity_type: entityType,
    entity_uuid: entityUuid,
    action,
    payload,
    status: 'pending',
    created_at: new Date().toISOString(),
  });

  if (dexieDb === db) {
    notifySyncQueueUpdated();
  }

  return queueId;
}
