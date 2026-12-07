import { deserialize, serialize } from './model.js';

export const STORAGE_KEY = 'projecthub.v1';

export function createStorage(storage, initialState) {
  let baseline;
  return {
    read() {
      baseline = storage.getItem(STORAGE_KEY);
      return baseline === null ? initialState() : deserialize(baseline);
    },
    write(state) {
      if (storage.getItem(STORAGE_KEY) !== baseline) {
        throw new Error('Os dados foram alterados em outra aba. Atualize a página antes de salvar.');
      }
      const raw = serialize(state);
      try {
        storage.setItem(STORAGE_KEY, raw);
      } catch {
        throw new Error('O navegador não conseguiu salvar os dados. Verifique o espaço e as permissões.');
      }
      baseline = raw;
    },
  };
}
