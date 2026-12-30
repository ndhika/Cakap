import { db } from './dexie';
export { createLocalMeta } from '../services/api.js';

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