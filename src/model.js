export const PROJECT_STATUS = {
  planned: 'Planejado', active: 'Em andamento', paused: 'Em pausa', done: 'Concluído',
};
export const TASK_STATUS = {
  todo: 'A fazer', doing: 'Em andamento', review: 'Em revisão', done: 'Concluída',
};
export const PRIORITIES = { low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
export const TYPES = { personal: 'Pessoal', business: 'Empresarial' };
export const COLORS = {
  indigo: 'Índigo', teal: 'Verde', orange: 'Laranja', pink: 'Rosa', blue: 'Azul', violet: 'Roxo',
};
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_RECORDS = 5000;
const MAX_SUBTASKS = 50;
const MAX_ACTIVITY = 500;

export function localDate(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}

export function dateOffset(days, date = new Date()) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return localDate(result);
}

function fail(message) {
  throw new Error(message);
}

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Registro inválido.');
  return value;
}

function list(value, limit) {
  if (!Array.isArray(value) || value.length > limit) fail('Lista inválida ou acima do limite.');
  return value;
}

function string(value, max, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    fail('Campo de texto vazio ou acima do limite.');
  }
  return value.trim();
}

function id(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value)) fail('Identificador inválido.');
  return value;
}

function choice(value, choices) {
  if (typeof value !== 'string' || !Object.hasOwn(choices, value)) fail('Opção inválida.');
  return value;
}

function date(value) {
  if (value === '') return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    fail('Data inválida.');
  }
  const parsed = new Date(value + 'T00:00:00Z');
  if (Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail('Data inválida.');
  return value;
}

function interval(value) {
  const start = date(value.start);
  const due = date(value.due);
  if (start && due && start > due) fail('O prazo deve ser igual ou posterior à data de início.');
  return { start, due };
}

function unique(items) {
  if (new Set(items.map(item => item.id)).size !== items.length) fail('Identificadores duplicados.');
  return items;
}

function project(value) {
  record(value);
  return {
    id: id(value.id), title: string(value.title, 100),
    description: string(value.description, 1000, false),
    status: choice(value.status, PROJECT_STATUS), priority: choice(value.priority, PRIORITIES),
    type: choice(value.type, TYPES), color: choice(value.color, COLORS), ...interval(value),
  };
}

function subtask(value) {
  record(value);
  if (typeof value.done !== 'boolean') fail('Status de subtarefa inválido.');
  return { id: id(value.id), title: string(value.title, 120), done: value.done };
}

function task(value) {
  record(value);
  return {
    id: id(value.id), projectId: id(value.projectId), title: string(value.title, 100),
    description: string(value.description, 1000, false),
    status: choice(value.status, TASK_STATUS), priority: choice(value.priority, PRIORITIES),
    ...interval(value), subtasks: unique(list(value.subtasks, MAX_SUBTASKS).map(subtask)),
  };
}

export const ACTIVITY_TYPES = {
  create: 'Criação', edit: 'Edição', delete: 'Exclusão', move: 'Mudança de status', import: 'Importação',
};

function activity(value) {
  record(value);
  const time = string(value.time, 24);
  const parsed = new Date(time);
  if (Number.isNaN(+parsed) || parsed.toISOString() !== time) fail('Data de atividade inválida.');
  string(value.text, 400);
  return { id: id(value.id), time, type: choice(value.type, ACTIVITY_TYPES), text: value.text };
}

export function validate(value) {
  record(value);
  if (value.version !== 1) fail('Versão de backup incompatível.');
  const projects = unique(list(value.projects, MAX_RECORDS).map(project));
  const tasks = unique(list(value.tasks, MAX_RECORDS).map(task));
  const projectIds = new Set(projects.map(item => item.id));
  if (tasks.some(item => !projectIds.has(item.projectId))) fail('Há tarefas vinculadas a projetos inexistentes.');
  const activities = unique(list(value.activities, MAX_ACTIVITY).map(activity));
  return { version: 1, projects, tasks, activities, theme: choice(value.theme, { light: true, dark: true }) };
}

export function deserialize(raw) {
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) fail('O backup excede 5 MB.');
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    fail('O arquivo não contém JSON válido.');
  }
  return validate(data);
}

export function serialize(state) {
  const raw = JSON.stringify(state);
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) fail('Os dados excedem o limite de 5 MB.');
  return raw;
}

function log(state, type, text) {
  const entry = { id: newId(), time: new Date().toISOString(), type, text };
  return { ...state, activities: [entry, ...state.activities].slice(0, MAX_ACTIVITY) };
}

export function newId() {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function saveRecord(state, entity, value) {
  const key = entity === 'project' ? 'projects' : 'tasks';
  const item = entity === 'project' ? project(value) : task(value);
  const previous = state[key].find(entry => entry.id === item.id);
  if (previous && JSON.stringify(previous) === JSON.stringify(item)) return state;
  const entries = previous
    ? state[key].map(entry => entry.id === item.id ? item : entry)
    : [...state[key], item];
  const action = entity === 'project'
    ? (previous ? 'Projeto atualizado' : 'Projeto criado')
    : (previous ? 'Tarefa atualizada' : 'Tarefa criada');
  const text = `${action}: ${item.title}`;
  return validate(log({ ...state, [key]: entries }, previous ? 'edit' : 'create', text));
}

export function deleteRecord(state, entity, itemId) {
  const key = entity === 'project' ? 'projects' : 'tasks';
  const item = state[key].find(entry => entry.id === itemId);
  if (!item) return state;
  const next = { ...state, [key]: state[key].filter(entry => entry.id !== itemId) };
  if (entity === 'project') next.tasks = state.tasks.filter(entry => entry.projectId !== itemId);
  return log(next, 'delete', `${entity === 'project' ? 'Projeto excluído' : 'Tarefa excluída'}: ${item.title}`);
}

export function moveTask(state, itemId, status) {
  choice(status, TASK_STATUS);
  const item = state.tasks.find(entry => entry.id === itemId);
  if (!item || item.status === status) return state;
  const tasks = state.tasks.map(entry => entry.id === itemId ? { ...entry, status } : entry);
  return log({ ...state, tasks }, 'move', `${item.title} → ${TASK_STATUS[status]}`);
}

export function toggleSubtask(state, itemId, subtaskId, done) {
  const item = state.tasks.find(entry => entry.id === itemId);
  if (!item) return state;
  return saveRecord(state, 'task', {
    ...item, subtasks: item.subtasks.map(entry => entry.id === subtaskId ? { ...entry, done } : entry),
  });
}

export function decodeBackup(bytes) {
  if (bytes.byteLength > MAX_BACKUP_BYTES) fail('O backup excede 5 MB.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    fail('O arquivo não contém UTF-8 válido.');
  }
}

export function importBackup(raw) {
  const state = deserialize(raw);
  return { state, raw: serialize(state) };
}

export function clearWorkspace(state) {
  return log({ ...state, projects: [], tasks: [], activities: [] }, 'delete', 'Espaço de trabalho limpo');
}

export function progress(tasks) {
  const done = tasks.filter(item => item.status === 'done').length;
  return { total: tasks.length, done, percent: tasks.length ? Math.round(done / tasks.length * 100) : 0 };
}

export function overdue(item, today = localDate()) {
  return Boolean(item.due && item.due < today && item.status !== 'done');
}

export function dashboard(state, today = localDate()) {
  const counts = Object.fromEntries(Object.keys(TASK_STATUS).map(status => [
    status, state.tasks.filter(item => item.status === status).length,
  ]));
  return {
    ...progress(state.tasks), counts,
    active: state.projects.filter(item => item.status === 'active').length,
    overdue: state.tasks.filter(item => overdue(item, today)).length,
  };
}
