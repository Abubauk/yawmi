// Хранилище: IndexedDB в браузере. Если она недоступна (например, во встроенном
// предпросмотре), данные живут в памяти до закрытия вкладки.
const DB_NAME = 'yawmi';
const VERSION = 2;
const STORES = ['sessions', 'courses', 'photos', 'kv', 'routines', 'checks'];

let idb = null;
let mem = null;
export let persistent = false;

const wrap = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function openDb() {
  return new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('timeout')), 5000);
    const r = indexedDB.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' }).createIndex('date', 'date');
      for (const n of STORES.slice(1)) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' });
    };
    r.onsuccess = () => { clearTimeout(timer); res(r.result); };
    r.onerror = () => { clearTimeout(timer); rej(r.error); };
    r.onblocked = () => { clearTimeout(timer); rej(new Error('blocked')); };
  });
}

export async function open() {
  try {
    if (!self.indexedDB) throw new Error('no idb');
    idb = await openDb();
    await put('kv', { id: '_probe', at: Date.now() });
    persistent = true;
    try { await navigator.storage?.persist?.(); } catch {}
  } catch (e) {
    console.warn('IndexedDB недоступна, данные только в памяти', e);
    idb = null;
    persistent = false;
    mem = Object.fromEntries(STORES.map(n => [n, new Map()]));
  }
}

const os = (name, mode) => idb.transaction(name, mode).objectStore(name);

export async function all(name) {
  if (!idb) return [...mem[name].values()];
  return wrap(os(name, 'readonly').getAll());
}
export async function get(name, id) {
  if (!idb) return mem[name].get(id);
  return wrap(os(name, 'readonly').get(id));
}
export async function put(name, obj) {
  if (!idb) { mem[name].set(obj.id, obj); return; }
  await wrap(os(name, 'readwrite').put(obj));
}
export async function putMany(name, list) {
  if (!list.length) return;
  if (!idb) { list.forEach(o => mem[name].set(o.id, o)); return; }
  await new Promise((res, rej) => {
    const t = idb.transaction(name, 'readwrite');
    const s = t.objectStore(name);
    list.forEach(o => s.put(o));
    t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export async function del(name, id) {
  if (!idb) { mem[name].delete(id); return; }
  await wrap(os(name, 'readwrite').delete(id));
}
export async function delMany(name, ids) {
  if (!ids.length) return;
  if (!idb) { ids.forEach(i => mem[name].delete(i)); return; }
  await new Promise((res, rej) => {
    const t = idb.transaction(name, 'readwrite');
    const s = t.objectStore(name);
    ids.forEach(i => s.delete(i));
    t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
export async function keys(name) {
  if (!idb) return [...mem[name].keys()];
  return wrap(os(name, 'readonly').getAllKeys());
}
export async function clearAll() {
  for (const n of STORES) {
    if (!idb) mem[n].clear();
    else await wrap(os(n, 'readwrite').clear());
  }
}
