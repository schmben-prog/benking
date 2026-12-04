/* benking – local storage via IndexedDB. 100% on-device. */
(function (root) {
  'use strict';
  const DB_NAME = 'benking';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('transactions')) {
          const s = db.createObjectStore('transactions', { keyPath: 'id' });
          s.createIndex('by_date', 'date');
          s.createIndex('by_category', 'category');
        }
        if (!db.objectStoreNames.contains('rules')) db.createObjectStore('rules', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => resolve(out && out._result !== undefined ? out._result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
      if (out && typeof out.then === 'function') {
        out.then(r => { out._result = r; });
      }
    }));
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
  }

  const DB = {
    async addTransactions(list) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction('transactions', 'readwrite');
        const s = t.objectStore('transactions');
        let added = 0;
        for (const item of list) {
          if (!item.id) item.id = 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
          s.put(item); added++;
        }
        t.oncomplete = () => resolve(added);
        t.onerror = () => reject(t.error);
      });
    },
    async getAllTransactions() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const req = db.transaction('transactions').objectStore('transactions').getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => b.date.localeCompare(a.date) || (b.id || '').localeCompare(a.id || '')));
        req.onerror = () => reject(req.error);
      });
    },
    async putTransaction(item) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction('transactions', 'readwrite');
        t.objectStore('transactions').put(item);
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
    async clearTransactions() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction('transactions', 'readwrite');
        t.objectStore('transactions').clear();
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
    async getRules() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const req = db.transaction('rules').objectStore('rules').getAll();
        req.onsuccess = () => {
          const map = {};
          for (const r of req.result || []) map[r.key] = r.category;
          resolve(map);
        };
        req.onerror = () => reject(req.error);
      });
    },
    async saveRule(key, category) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction('rules', 'readwrite');
        t.objectStore('rules').put({ key, category });
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
    async getMeta(k) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const req = db.transaction('meta').objectStore('meta').get(k);
        req.onsuccess = () => resolve(req.result ? req.result.v : undefined);
        req.onerror = () => reject(req.error);
      });
    },
    async setMeta(k, v) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction('meta', 'readwrite');
        t.objectStore('meta').put({ k, v });
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    },
    async wipeAll() {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(['transactions', 'rules', 'meta'], 'readwrite');
        t.objectStore('transactions').clear();
        t.objectStore('rules').clear();
        t.objectStore('meta').clear();
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      });
    }
  };

  root.BenkingDB = DB;
})(typeof self !== 'undefined' ? self : globalThis);
