import { deserialize, newId, serialize } from './model.js';

export const STORAGE_KEY = 'projecthub.v1';
const DATABASE = 'projecthub';
const STORE = 'workspace';
const SNAPSHOT = 'snapshot';
// Reserve the same metadata space in every snapshot, including before any restoration.
const NO_RESTORATION = '0000-00-00T00:00:00.000Z';

function restorationTime(snapshot) {
  const value = snapshot?.restoredAt;
  return typeof value === 'string' && value !== NO_RESTORATION && Number.isFinite(Date.parse(value)) ? value : null;
}

export class UnreadableSnapshot extends Error {
  constructor(raw, cause) {
    super('Os dados locais não puderam ser lidos.', { cause });
    this.raw = raw;
  }
}

export class DivergentSnapshots extends Error {
  constructor(currentRaw, legacyRaw) {
    super('Há versões divergentes dos dados locais. Exporte as duas cópias antes de decidir.');
    this.currentRaw = currentRaw;
    this.legacyRaw = legacyRaw;
    this.canUseCurrent = isReadable(currentRaw);
    this.canUseLegacy = isReadable(legacyRaw);
  }
}

function isReadable(raw) {
  try {
    deserialize(raw);
    return true;
  } catch {
    return false;
  }
}

async function legacyFingerprint(raw) {
  if (raw === null) return null;
  // JSON string encoding distinguishes even isolated UTF-16 code units.
  if (!globalThis.crypto?.subtle) return 'raw:' + raw;
  const bytes = new TextEncoder().encode(JSON.stringify(raw));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return 'sha256:' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

// The read and conditional put execute in one readwrite transaction.
export function indexedRepository(indexedDB) {
  let opening;

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          opening = undefined;
        };
        resolve(database);
      };
    }).catch(error => {
      opening = undefined;
      throw error;
    });
    return opening;
  }

  async function run(update) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, update ? 'readwrite' : 'readonly');
      const records = transaction.objectStore(STORE);
      const request = records.get(SNAPSHOT);
      let result;
      let failure;

      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure || transaction.error);
      request.onsuccess = () => {
        try {
          const current = request.result ?? null;
          result = update ? update(current) : current;
          if (update) records.put(result, SNAPSHOT);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  }

  return { read: () => run(), update: run };
}

class RevisionConflict extends Error {
  constructor() {
    super('Os dados foram alterados em outra aba. Atualize a página antes de salvar.');
  }
}

export function createStorage(repository, legacyStorage, initialState) {
  let baseline;
  let recovery;

  const legacyRaw = () => legacyStorage().getItem(STORAGE_KEY);

  async function commit(state, raw, { restore = false, clearRestoration = false, resolution } = {}) {
    const expected = baseline;
    const allowed = !recovery || (recovery instanceof DivergentSnapshots
      ? resolution === recovery
      : restore);
    if (!expected || !allowed) {
      throw new Error('O armazenamento está em modo de recuperação. Nenhum dado foi gravado.');
    }

    let saved;
    try {
      saved = await repository.update(current => {
        if (Boolean(current) !== expected.persisted || (current?.revision ?? null) !== expected.revision ||
            legacyRaw() !== expected.legacy) {
          throw new RevisionConflict();
        }
        return {
          revision: newId(),
          raw,
          restoredAt: restore ? new Date().toISOString() : (clearRestoration ? null : restorationTime(current)) ?? NO_RESTORATION,
          // Keep the legacy key intact. A compare followed by removeItem could erase a write from an old tab.
          legacyFingerprint: expected.fingerprint ?? current?.legacyFingerprint ?? null,
        };
      });
    } catch (error) {
      if (error instanceof RevisionConflict) throw error;
      throw new Error('O navegador não conseguiu salvar os dados. Verifique o espaço e as permissões.', { cause: error });
    }

    baseline = { ...expected, persisted: true, revision: saved.revision };
    recovery = undefined;
    return { state, restoredAt: restorationTime(saved) };
  }

  return {
    async read() {
      baseline = undefined;
      const saved = await repository.read();
      const legacy = legacyRaw();
      const fingerprint = await legacyFingerprint(legacy);
      baseline = { persisted: Boolean(saved), revision: saved?.revision ?? null, legacy, fingerprint };
      recovery = undefined;
      if (saved && legacy !== null && legacy !== saved.raw && fingerprint !== saved.legacyFingerprint) {
        recovery = new DivergentSnapshots(saved.raw, legacy);
        throw recovery;
      }
      const raw = saved ? saved.raw : legacy;
      try {
        const state = !saved && raw === null ? initialState() : deserialize(raw);
        return { state, restoredAt: restorationTime(saved) };
      } catch (error) {
        recovery = new UnreadableSnapshot(raw, error);
        throw recovery;
      }
    },
    write(state, { clearRestoration = false } = {}) {
      return commit(state, serialize(state), { clearRestoration });
    },
    restore(prepared) {
      return commit(prepared.state, prepared.raw, { restore: true });
    },
    resolve(conflict, source, prepared) {
      if (!(conflict instanceof DivergentSnapshots) || conflict !== recovery) throw new RevisionConflict();
      if (source === 'backup') return commit(prepared.state, prepared.raw, { restore: true, resolution: conflict });
      if (source !== 'current' && source !== 'legacy') throw new Error('Cópia inválida.');
      const raw = source === 'current' ? conflict.currentRaw : conflict.legacyRaw;
      return commit(deserialize(raw), raw, { clearRestoration: source === 'legacy', resolution: conflict });
    },
  };
}
