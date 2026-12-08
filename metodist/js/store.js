/* Жобаларды браузердің IndexedDB қоймасында сақтау (суреттер көп орын алады, localStorage жетпейді). */
(function () {
  const DB = 'metodist', STORE = 'projects';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return dbp;
  }

  function tx(mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const s = t.objectStore(STORE);
      const out = fn(s);
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : undefined);
      t.onerror = () => reject(t.error);
    }));
  }

  const Store = {
    put: p => tx('readwrite', s => s.put(p)),
    get: id => tx('readonly', s => s.get(id)),
    remove: id => tx('readwrite', s => s.delete(id)),
    all: () => tx('readonly', s => s.getAll()).then(list => (list || []).sort((a, b) => (b.updated || 0) - (a.updated || 0))),
  };

  window.Store = Store;
})();
