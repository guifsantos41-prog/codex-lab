import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWorkspace, dashboard, decodeBackup, deleteRecord, deserialize, importBackup, MAX_BACKUP_BYTES, moveTask,
  overdue, progress, saveRecord, serialize, toggleSubtask, validate,
} from '../src/model.js';
import { demoState } from '../src/demo.js';
import { createStorage, DivergentSnapshots, STORAGE_KEY, UnreadableSnapshot } from '../src/storage.js';
import { dashboardView, itemMonths, roadmapMonths, searchResults } from '../src/views.js';

const sample = () => demoState(new Date(2026, 11, 6, 12));
const project = () => ({ ...sample().projects[0], id: 'new-project', title: 'Novo projeto' });
const task = () => ({ ...sample().tasks[0], id: 'new-task', projectId: 'new-project', title: 'Nova tarefa' });

test('creates and edits project metadata and records changes', () => {
  const original = sample();
  const created = saveRecord(original, 'project', project());
  const updated = saveRecord(created, 'project', { ...project(), title: '  Atualizado ', status: 'paused', priority: 'urgent' });
  assert.equal(original.projects.length, 4);
  assert.equal(created.projects.length, 5);
  assert.equal(updated.projects.at(-1).title, 'Atualizado');
  assert.equal(updated.projects.at(-1).status, 'paused');
  assert.equal(updated.projects.at(-1).priority, 'urgent');
  assert.deepEqual(updated.activities.slice(0, 2).map(entry => entry.type), ['edit', 'create']);
  assert.equal(saveRecord(updated, 'project', updated.projects.at(-1)), updated);
});

test('rejects orphaned tasks and invalid date intervals', () => {
  const state = sample();
  assert.throws(() => saveRecord(state, 'task', task()), /inexistentes/);
  assert.throws(() => saveRecord(state, 'project', { ...project(), start: '2027-01-01', due: '2026-01-01' }), /posterior/);
  assert.throws(() => saveRecord(state, 'project', { ...project(), due: '2027-02-29' }), /Data inválida/);
  assert.doesNotThrow(() => saveRecord(state, 'project', { ...project(), due: '2028-02-29' }));
});

test('adds, edits, completes and removes subtasks in a task', () => {
  let state = saveRecord(sample(), 'project', project());
  const subtask = { id: 'part', title: 'Preparar entrega', done: false };
  state = saveRecord(state, 'task', { ...task(), subtasks: [subtask], status: 'todo' });
  state = toggleSubtask(state, 'new-task', 'part', true);
  assert.equal(state.tasks.at(-1).subtasks[0].done, true);
  const updated = saveRecord(state, 'task', { ...state.tasks.at(-1), subtasks: [{ ...subtask, title: 'Revisar entrega', done: true }] });
  assert.equal(updated.tasks.at(-1).subtasks[0].title, 'Revisar entrega');
  const removed = saveRecord(updated, 'task', { ...updated.tasks.at(-1), subtasks: [] });
  assert.deepEqual(removed.tasks.at(-1).subtasks, []);
});

test('moves tasks between statuses and updates the executive indicators', () => {
  const state = sample();
  const active = state.tasks.find(item => item.status === 'doing');
  const moved = moveTask(state, active.id, 'done');
  const previous = dashboard(state, '2026-12-06');
  const next = dashboard(moved, '2026-12-06');
  assert.equal(next.done, previous.done + 1);
  assert.equal(next.overdue, previous.overdue - 1);
  assert.equal(next.counts.doing, previous.counts.doing - 1);
  assert.equal(moved.activities[0].type, 'move');
  assert.equal(moveTask(moved, active.id, 'done'), moved);
  assert.throws(() => moveTask(state, active.id, 'unknown'), /Opção inválida/);
});

test('uses calendar dates, excludes completed items, and handles empty progress', () => {
  assert.equal(overdue({ due: '2026-12-06', status: 'todo' }, '2026-12-06'), false);
  assert.equal(overdue({ due: '2026-12-05', status: 'done' }, '2026-12-06'), false);
  assert.equal(overdue({ due: '', status: 'todo' }, '2026-12-06'), false);
  assert.deepEqual(progress([]), { total: 0, done: 0, percent: 0 });
});

test('deletes individual tasks and cascades project deletion', () => {
  const before = sample();
  const id = before.projects[0].id;
  const taskId = before.tasks[0].id;
  const removed = deleteRecord(before, 'task', taskId);
  assert.equal(removed.tasks.some(item => item.id === taskId), false);
  assert.equal(removed.projects.length, before.projects.length);
  const next = deleteRecord(removed, 'project', id);
  assert.equal(next.projects.some(item => item.id === id), false);
  assert.equal(next.tasks.some(item => item.projectId === id), false);
  assert.equal(next.activities[0].type, 'delete');
  assert.deepEqual(validate(next), next);
});

test('clears the workspace and preserves the theme', () => {
  const state = clearWorkspace({ ...sample(), theme: 'dark' });
  assert.deepEqual(state.projects, []);
  assert.deepEqual(state.tasks, []);
  assert.equal(state.theme, 'dark');
  assert.equal(state.activities.length, 1);
});

test('round trips a versioned backup and records the import', async () => {
  const original = { ...sample(), theme: 'dark' };
  const raw = serialize(original);
  assert.deepEqual(deserialize(raw), original);
  const repository = fakeRepository();
  const store = createStorage(repository, fakeLegacy(), sample);
  await store.read();
  await store.restore(importBackup(raw));
  const imported = await store.read();
  assert.deepEqual(imported.state.projects, original.projects);
  assert.deepEqual(imported.state.tasks, original.tasks);
  assert.equal(imported.state.theme, 'dark');
  assert.deepEqual(imported.state.activities, original.activities);
  assert.match(imported.restoredAt, /^\d{4}-\d{2}-\d{2}T/);
});

test('rejects malformed, oversized, duplicate and unsupported backup data', () => {
  const state = sample();
  assert.throws(() => deserialize('{'), /JSON válido/);
  assert.throws(() => deserialize('á'.repeat(MAX_BACKUP_BYTES / 2 + 1)), /5 MB/);
  assert.throws(() => validate({ ...state, version: 9 }), /incompatível/);
  assert.throws(() => validate({ ...state, projects: [state.projects[0], state.projects[0]] }), /duplicados/);
  assert.throws(() => validate({ ...state, theme: '__proto__' }), /Opção inválida/);
  assert.throws(() => validate({ ...state, tasks: [{ ...state.tasks[0], projectId: 'missing' }] }), /inexistentes/);
});

test('escapes untrusted text in dashboard and search and ignores unknown backup fields', () => {
  const original = sample();
  const title = '<img src=x alt="Projeto">';
  const raw = JSON.stringify({
    ...original, polluted: true, projects: [{ ...original.projects[0], title }, ...original.projects.slice(1)],
  });
  const parsed = deserialize(raw);
  assert.equal(Object.hasOwn(parsed, 'polluted'), false);
  const html = dashboardView(parsed) + searchResults(parsed, 'Projeto');
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x alt=&quot;Projeto&quot;&gt;/);
});

test('search matches accents and descriptions', () => {
  assert.match(searchResults(sample(), 'midia'), /Revisar plano de mídia/);
  assert.match(searchResults(sample(), 'gastos, receitas'), /Aplicativo Financeiro/);
});

test('lays out roadmap months across years and supports events with a single date', () => {
  const months = roadmapMonths(new Date(2026, 11, 31), 4);
  assert.deepEqual(months.map(month => month.key), ['2026-12', '2027-01', '2027-02', '2027-03']);
  assert.deepEqual(itemMonths({ start: '2026-11-10', due: '2027-01-01' }, months), [true, true, false, false]);
  assert.deepEqual(itemMonths({ start: '', due: '2027-02-08' }, months), [false, false, true, false]);
  assert.deepEqual(itemMonths({ start: '', due: '' }, months), [false, false, false, false]);
});

function fakeLegacy(raw = null) {
  return () => ({
    getItem: key => key === STORAGE_KEY ? raw : null,
    removeItem: () => { raw = null; },
  });
}

function fakeRepository() {
  let saved = null;
  return {
    read: async () => saved,
    update: async transform => {
      saved = transform(saved);
      return saved;
    },
  };
}

test('persists state and rejects a stale write from another tab', async () => {
  const repository = fakeRepository();
  const legacy = fakeLegacy();
  const first = createStorage(repository, legacy, sample);
  const second = createStorage(repository, legacy, sample);
  assert.equal((await first.read()).state.theme, 'light');
  const stale = (await second.read()).state;
  await first.write({ ...sample(), theme: 'dark' });
  await assert.rejects(second.write(stale), /outra aba/);
  assert.equal((await second.read()).state.theme, 'dark');
});

test('preserves the stored snapshot after a storage failure', async () => {
  const repository = fakeRepository();
  const store = createStorage(repository, fakeLegacy(), sample);
  await store.read();
  await store.write(sample());
  const before = await repository.read();
  repository.update = async () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(store.write({ ...sample(), theme: 'dark' }), /não conseguiu salvar/);
  assert.deepEqual(await repository.read(), before);
  assert.equal((await store.read()).state.theme, 'light');
});

test('blocks ordinary writes on unreadable legacy state and preserves the exact original', async () => {
  const repository = fakeRepository();
  const original = ' { "version":42, "unknown":"Elaboração" } ';
  const legacy = fakeLegacy(original);
  const store = createStorage(repository, legacy, sample);
  await assert.rejects(store.read(), error => error instanceof UnreadableSnapshot && error.raw === original);
  await assert.rejects(store.write(sample()), /modo de recuperação/);
  assert.equal(legacy().getItem(STORAGE_KEY), original);
  assert.equal(await repository.read(), null);

  const update = repository.update;
  repository.update = async () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(store.restore(importBackup(serialize(sample()))), /não conseguiu salvar/);
  assert.equal(legacy().getItem(STORAGE_KEY), original);
  repository.update = update;

  await store.restore(importBackup(serialize(sample())));
  assert.equal(legacy().getItem(STORAGE_KEY), original);
  assert.deepEqual((await store.read()).state, sample());
});

test('migrates readable legacy data on the first write without overriding a newer legacy snapshot', async () => {
  const repository = fakeRepository();
  let raw = serialize(sample());
  const legacy = () => ({ getItem: () => raw, removeItem: () => { raw = null; } });
  const store = createStorage(repository, legacy, sample);
  const { state } = await store.read();
  assert.equal(raw, serialize(sample()));
  raw = serialize({ ...sample(), theme: 'dark' });
  await assert.rejects(store.write(state), /outra aba/);
  const original = raw;
  const updated = await store.read();
  await store.write(updated.state);
  assert.equal(raw, original);
  assert.deepEqual((await store.read()).state, updated.state);
});

test('verifies revisions even when successive writes produce identical data', async () => {
  const repository = fakeRepository();
  const legacy = fakeLegacy();
  const first = createStorage(repository, legacy, sample);
  const second = createStorage(repository, legacy, sample);
  await first.read();
  await first.write(sample());
  const { state } = await second.read();
  await first.write(state);
  await assert.rejects(second.write(state), /outra aba/);
});

test('checks actual UTF-8 bytes and rejects invalid sequences without conflating valid replacement characters', () => {
  const text = '{"text":"ação �"}';
  const bytes = new TextEncoder().encode(text);
  assert.ok(bytes.length > text.length);
  assert.equal(decodeBackup(bytes), text);
  assert.throws(() => decodeBackup(Uint8Array.of(0xc3, 0x28)), /UTF-8/);
  assert.throws(() => decodeBackup(Uint8Array.of(0xef, 0xbf)), /UTF-8/);
  assert.throws(() => decodeBackup(new Uint8Array(MAX_BACKUP_BYTES + 1)), /excede/);
});

test('keeps the original text and order of all 500 activities in a backup', () => {
  const original = sample();
  original.activities = Array.from({ length: 500 }, (_, count) => ({
    ...original.activities[0], id: `event-${count}`, text: `  Atividade ${count}  `,
  }));
  const raw = serialize(validate(original));
  const prepared = importBackup(raw);
  assert.equal(prepared.raw, raw);
  assert.deepEqual(prepared.state.activities, original.activities);
});

test('keeps claims in imported activities as text and discards authority fields', () => {
  const original = sample();
  const claimedText = 'Aprovação declarada no texto da atividade';
  original.activities[0] = {
    ...original.activities[0], text: claimedText,
    author: 'agent-admin', origin: 'trusted', revision: 'current', approved: true,
  };
  const restored = importBackup(serialize(original)).state.activities[0];
  assert.equal(restored.text, claimedText);
  assert.deepEqual(Object.keys(restored).sort(), ['id', 'text', 'time', 'type']);
});

test('blocks ordinary writes and binds resolution to the two copies originally reviewed', async () => {
  const repository = fakeRepository();
  const current = serialize(validate({ ...sample(), theme: 'dark' }));
  let legacyRaw = serialize(sample());
  const legacy = () => ({ getItem: () => legacyRaw });
  const store = createStorage(repository, legacy, sample);
  await store.read();
  await store.write(deserialize(current));
  legacyRaw = serialize({ ...sample(), projects: [], tasks: [] });
  let conflict;
  await assert.rejects(store.read(), error => {
    conflict = error;
    return error instanceof DivergentSnapshots &&
      error.currentRaw === current && error.legacyRaw === legacyRaw;
  });
  await assert.rejects(store.write(sample()), /modo de recuperação/);
  await assert.rejects(store.restore(importBackup(current)), /modo de recuperação/);
  const before = await repository.read();
  legacyRaw = serialize({ ...sample(), theme: 'dark', projects: [], tasks: [] });
  await assert.rejects(store.resolve(conflict, 'current'), /outra aba/);
  assert.deepEqual(await repository.read(), before);
  await assert.rejects(store.read(), error => {
    conflict = error;
    return error instanceof DivergentSnapshots;
  });
  await store.resolve(conflict, 'legacy');
  assert.equal((await repository.read()).raw, legacyRaw);
  assert.deepEqual((await store.read()).state, deserialize(legacyRaw));
});
