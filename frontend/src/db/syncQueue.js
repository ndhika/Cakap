import { db } from './dexie';

export function createLocalMeta({ success, code, message, data = null }) {
  return {
    success,
    meta: {
      code,
      message,
      level: success ? 'info' : 'error',
      timestamp: new Date().toISOString(),
    },
    data,
  };
}

export async function enqueueSyncItem({ entityType, entityUuid, action = 'CREATE', payload }) {
  return db.sync_queue.add({
    entity_type: entityType,
    entity_uuid: entityUuid,
    action,
    payload,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
}