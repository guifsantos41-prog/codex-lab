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
  let recovery = false;

  const legacyRaw = () => legacyStorage().getItem(STORAGE_KEY);

  async function commit(state, raw, { restore = false, clearRestoration = false } = {}) {
    const expected = baseline;
    if (!expected || (recovery && !restore)) {
      throw new Error('O armazenamento está em modo de recuperação. Nenhum dado foi gravado.');
    }

    let saved;
    try {
      saved = await repository.update(current => {
        if (Boolean(current) !== expected.persisted || (current?.revision ?? null) !== expected.revision ||
            (!current && legacyRaw() !== expected.raw)) {
          throw new RevisionConflict();
        }
        return {
          revision: newId(),
          raw,
          restoredAt: restore ? new Date().toISOString() : (clearRestoration ? null : restorationTime(current)) ?? NO_RESTORATION,
        };
      });
    } catch (error) {
      if (error instanceof RevisionConflict) throw error;
      throw new Error('O navegador não conseguiu salvar os dados. Verifique o espaço e as permissões.', { cause: error });
    }

    baseline = { persisted: true, revision: saved.revision, raw: null };
    recovery = false;
    if (expected.raw !== null) {
      // The IndexedDB snapshot is authoritative after commit, even if legacy cleanup fails.
      try {
        if (legacyRaw() === expected.raw) legacyStorage().removeItem(STORAGE_KEY);
      } catch {
        // A cleanup failure must not turn a committed write into a reported failure.
      }
    }
    return { state, restoredAt: restorationTime(saved) };
  }

  return {
    async read() {
      baseline = undefined;
      const saved = await repository.read();
      const raw = saved ? saved.raw : legacyRaw();
      const reference = { persisted: Boolean(saved), revision: saved?.revision ?? null, raw: saved ? null : raw };
      let state;
      try {
        state = !saved && raw === null ? initialState() : deserialize(raw);
      } catch (error) {
        baseline = reference;
        recovery = true;
        throw new UnreadableSnapshot(raw, error);
      }
      baseline = reference;
      recovery = false;
      return { state, restoredAt: restorationTime(saved) };
    },
    write(state, { clearRestoration = false } = {}) {
      return commit(state, serialize(state), { clearRestoration });
    },
    restore(prepared) {
      return commit(prepared.state, prepared.raw, { restore: true });
    },
  };
}
