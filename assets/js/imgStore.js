/*
 * imgStore.js — 用 IndexedDB 存图片，解决「本地存储已满」
 *
 *   await ImgStore.save('avatar_kyo', file)        // 存图片（会自动压缩）
 *   const url = await ImgStore.getURL('avatar_kyo') // 取出来放进 <img src>
 *   await ImgStore.remove('avatar_kyo')            // 删除一张
 *   await ImgStore.clear()                         // 全部清空（重置演示数据时用）
 *   await ImgStore.migrateFromLocalStorage()       // 把旧的 base64 图片搬过来，腾出 localStorage
 *   ImgStore.usage()                               // 在控制台看 localStorage 用了多少
 */
(function () {
  const DB_NAME = 'carat-demo';
  const STORE = 'images';
  const urlCache = {}; // 避免同一张图重复生成网址

  // ---------- 打开数据库 ----------
  let dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function run(mode, fn) {
    return openDB().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, mode);
          const result = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
          tx.onerror = () => reject(tx.error);
        })
    );
  }

  // ---------- 压缩图片 ----------
  // 动图（gif / webp 动画）和视频不压缩，保持原样，否则会变成静态图
  async function compress(file, maxSize = 512, quality = 0.85) {
    if (!(file instanceof Blob)) return file;
    const type = file.type || '';
    if (!type.startsWith('image/') || type === 'image/gif' || type === 'image/svg+xml') return file;
    if (type === 'image/webp' && file.size > 300 * 1024) return file; // 可能是动图，跳过

    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    const out = await new Promise((r) => canvas.toBlob(r, 'image/webp', quality));
    return out && out.size < file.size ? out : file; // 压完反而更大就用原图
  }

  // base64 字符串 → 文件
  function dataURLToBlob(dataURL) {
    const [head, body] = dataURL.split(',');
    const mime = (head.match(/data:(.*?);/) || [])[1] || 'application/octet-stream';
    const bin = atob(body);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  // ---------- 对外功能 ----------
  async function save(key, fileOrDataURL, opts = {}) {
    let blob = typeof fileOrDataURL === 'string' ? dataURLToBlob(fileOrDataURL) : fileOrDataURL;
    if (opts.compress !== false) blob = await compress(blob, opts.maxSize, opts.quality);
    await run('readwrite', (s) => s.put(blob, key));
    if (urlCache[key]) URL.revokeObjectURL(urlCache[key]);
    delete urlCache[key];
    return key;
  }

  async function getURL(key) {
    if (urlCache[key]) return urlCache[key];
    const blob = await run('readonly', (s) => s.get(key));
    if (!blob) return null;
    urlCache[key] = URL.createObjectURL(blob);
    return urlCache[key];
  }

  async function remove(key) {
    await run('readwrite', (s) => s.delete(key));
    if (urlCache[key]) URL.revokeObjectURL(urlCache[key]);
    delete urlCache[key];
  }

  async function clear() {
    await run('readwrite', (s) => s.clear());
    Object.values(urlCache).forEach((u) => URL.revokeObjectURL(u));
    Object.keys(urlCache).forEach((k) => delete urlCache[k]);
  }

  async function keys() {
    return run('readonly', (s) => s.getAllKeys());
  }

  // 把 localStorage 里所有 base64 图片搬去 IndexedDB。
  // 旧位置会改成 "idb:原来的key"，你的代码看到 "idb:" 开头就用 getURL 去取。
  async function migrateFromLocalStorage() {
    const moved = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k);
      if (typeof v === 'string' && v.startsWith('data:image/')) {
        await save(k, v);
        moved.push(k);
      }
    }
    moved.forEach((k) => localStorage.setItem(k, 'idb:' + k));
    console.log(`[ImgStore] 已搬走 ${moved.length} 张图片：`, moved);
    return moved;
  }

  // 如果值是 "idb:xxx"，返回能放进 <img src> 的网址；否则原样返回
  async function resolve(value) {
    if (typeof value === 'string' && value.startsWith('idb:')) return getURL(value.slice(4));
    return value;
  }

  function usage() {
    let total = 0;
    const rows = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const size = (k.length + (localStorage.getItem(k) || '').length) * 2; // 每个字约 2 字节
      total += size;
      rows.push({ key: k, KB: +(size / 1024).toFixed(1) });
    }
    rows.sort((a, b) => b.KB - a.KB);
    console.table(rows);
    console.log(`[ImgStore] localStorage 共用了约 ${(total / 1024 / 1024).toFixed(2)} MB（上限大约 5 MB）`);
    return rows;
  }

  window.ImgStore = { save, getURL, remove, clear, keys, resolve, compress, migrateFromLocalStorage, usage };

  /* ---------- Carat 配套：页面中的 idb: 地址自动换成可显示的网址 ---------- */
  const fix = (el) => {
    const src = el.getAttribute && el.getAttribute('src');
    if (src && src.startsWith('idb:') && !el.dataset.idbLoading) {
      el.dataset.idbLoading = '1';
      getURL(src.slice(4)).then((u) => { if (u && el.getAttribute('src') === src) el.setAttribute('src', u); delete el.dataset.idbLoading; }).catch(() => { delete el.dataset.idbLoading; });
    }
  };
  const scan = (root) => { if (!root || !root.querySelectorAll) return; if (root.matches && root.matches('img,video,audio,source')) fix(root); root.querySelectorAll('img[src^="idb:"],video[src^="idb:"],audio[src^="idb:"],source[src^="idb:"]').forEach(fix); };
  const start = () => {
    scan(document.body);
    new MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'attributes') fix(m.target); else m.addedNodes.forEach(scan); }))
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
