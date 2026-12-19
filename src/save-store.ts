import { AUTOSAVE_KEY } from './game/constants';

// 定期保存の本体だけを非同期で書く。即時保存の JSON は localStorage に残し、
// IndexedDB が利用できなくなっても、最後の即時保存からは再開できるようにする。
const STORE = 'snapshots';

function transaction<T>(mode: IDBTransactionMode, issue: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('lychgate-autosave', 1);
    let tx: IDBTransaction | undefined;
    let done = false;
    // 開けない環境や応答が途絶えた時に、起動・保存を待ち続けない。
    const timer = setTimeout(fail, 2000);
    function fail(): void {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { tx?.abort(); } catch { /* 既に終了 */ }
      reject(new Error('定期保存用のデータベースを利用できません'));
    }
    open.onblocked = open.onerror = fail;
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { autoIncrement: true });
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (done) return;
        tx = db.transaction(STORE, mode);
        tx.onabort = fail;
        const request = issue(tx.objectStore(STORE));
        // 個々の要求が成功しても、コミット時に容量不足などで失敗し得る。
        tx.oncomplete = () => {
          clearTimeout(timer);
          done = true;
          resolve(request.result);
        };
      } catch { fail(); }
      finally { db.close(); }
    };
  });
}

export function writeAutosave(snapshot: string, active: number): Promise<IDBValidKey> {
  return transaction('readwrite', (store) => {
    // 現在の記録は新しい番号を公表するまで必要。過去の記録は次の書き込みと一緒に片付ける。
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      // 別のタブが書き終え、公表を待っている可能性のある直前の記録も残す。
      const last = keys.result.at(-1);
      for (const key of keys.result) if (key !== active && key !== last) store.delete(key);
    };
    return store.add(snapshot);
  });
}

/** 番号がなければ即時保存の方が新しい。読み込み中に即時保存された場合もそちらを使う。 */
export async function readAutosave(): Promise<string | undefined> {
  try {
    let key = localStorage.getItem(AUTOSAVE_KEY);
    // 読み込み中に別タブが番号を更新したら一度だけ読み直す。番号が消えたら即時保存を使う。
    for (let attempt = 0; key && attempt < 2; attempt++) {
      const id = Number(key);
      const data = await transaction('readonly', store => store.get(id));
      const latest = localStorage.getItem(AUTOSAVE_KEY);
      if (key === latest) return typeof data === 'string' ? data : undefined;
      key = latest;
    }
  } catch { /* 即時保存から再開 */ }
  return;
}
