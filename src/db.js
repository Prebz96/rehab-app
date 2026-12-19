// Liten IndexedDB-hjelper. Alt lagres lokalt på telefonen.
const DB_NAME = 'rehab';
const VERSION = 1;
const STORES = ['sessions', 'notes'];

let dbPromise;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      for (const name of STORES) {
        if (!req.result.objectStoreNames.contains(name)) {
          req.result.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const result = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(result?.result ?? result);
    tx.onerror = () => reject(tx.error);
  });
}

export const put = (store, value) => run(store, 'readwrite', (s) => s.put(value));
export const del = (store, id) => run(store, 'readwrite', (s) => s.delete(id));
export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());

export async function exportAll() {
  return {
    app: 'rehab',
    version: 1,
    exportedAt: new Date().toISOString(),
    sessions: await getAll('sessions'),
    notes: await getAll('notes'),
  };
}

export async function importAll(data) {
  if (data?.app !== 'rehab' || !Array.isArray(data.sessions) || !Array.isArray(data.notes)) {
    throw new Error('Filen er ikke en backup fra denne appen.');
  }
  const db = await open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const name of STORES) {
      const s = tx.objectStore(name);
      s.clear();
      for (const item of data[name]) s.put(item);
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
