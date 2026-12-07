import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearWorkspace, dashboard, deleteRecord, deserialize, importBackup, MAX_BACKUP_BYTES, moveTask,
  overdue, progress, saveRecord, serialize, toggleSubtask, validate,
} from '../src/model.js';
import { demoState } from '../src/demo.js';
import { createStorage, STORAGE_KEY } from '../src/storage.js';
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

test('round trips a versioned backup and records the import', () => {
  const original = { ...sample(), theme: 'dark' };
  const raw = serialize(original);
  assert.deepEqual(deserialize(raw), original);
  const imported = importBackup(raw);
  assert.deepEqual(imported.projects, original.projects);
  assert.deepEqual(imported.tasks, original.tasks);
  assert.equal(imported.theme, 'dark');
  assert.equal(imported.activities[0].type, 'import');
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

function fakeStorage() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

test('persists state and rejects a stale write from another tab', () => {
  const storage = fakeStorage();
  const first = createStorage(storage, sample);
  const second = createStorage(storage, sample);
  assert.equal(first.read().theme, 'light');
  const stale = second.read();
  first.write({ ...sample(), theme: 'dark' });
  assert.throws(() => second.write(stale), /outra aba/);
  assert.equal(second.read().theme, 'dark');
});

test('preserves the stored snapshot after a storage failure', () => {
  const storage = fakeStorage();
  const adapter = createStorage(storage, sample);
  adapter.read();
  adapter.write(sample());
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => adapter.write({ ...sample(), theme: 'dark' }), /não conseguiu salvar/);
  assert.equal(deserialize(storage.getItem(STORAGE_KEY)).theme, 'light');
});
