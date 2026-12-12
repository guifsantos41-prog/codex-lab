import {
  clearWorkspace, decodeBackup, deleteRecord, importBackup, localDate, MAX_BACKUP_BYTES,
  moveTask, newId, saveRecord, serialize,
} from './model.js';
import { demoState } from './demo.js';
import { createStorage, DivergentSnapshots, indexedRepository, STORAGE_KEY, UnreadableSnapshot } from './storage.js';
import { icon } from './icons.js';
import {
  dashboardView, dataView, editorContent, escape, historyView, kanbanView,
  pages, projectsView, recoveryView, roadmapView, searchResults, sidebar, subtaskRow, tasksView, topbar,
} from './views.js';

const main = document.querySelector('#main');
const nav = document.querySelector('#sidebar');
const top = document.querySelector('#topbar');
const dialog = document.querySelector('#editor');
const backupFile = document.querySelector('#backup-file');
const notice = document.querySelector('#notice');
const filters = {};
const views = {
  dashboard: dashboardView, projects: projectsView, tasks: tasksView, kanban: kanbanView,
  roadmap: roadmapView, history: historyView, data: dataView,
};
const store = createStorage(indexedRepository(window.indexedDB), () => window.localStorage, demoState);
const changes = typeof BroadcastChannel === 'function' ? new BroadcastChannel('projecthub.workspace') : null;
let anchor = new Date();
let state;
let restoredAt;
let recovery;
let loading = false;
let legacyRefreshPending = false;
let saving = false;
let menuOpen = false;
let noticeTimeout;
let dialogOrigin;
let pendingConfirm;
let draggedTask;

function applySnapshot(snapshot) {
  ({ state, restoredAt } = snapshot);
  recovery = undefined;
  resetMissingFilters();
}

async function readWorkspace() {
  try {
    applySnapshot(await store.read());
  } catch (error) {
    recovery = error instanceof DivergentSnapshots ? error : {
      raw: error instanceof UnreadableSnapshot ? error.raw : undefined,
      replaceable: error instanceof UnreadableSnapshot,
    };
  }
}

async function loadWorkspace() {
  if (loading || saving) return;
  loading = true;
  try {
    await readWorkspace();
  } finally {
    loading = false;
    render();
    if (legacyRefreshPending) void refreshLegacy();
  }
}

function route() {
  const key = location.hash.slice(1);
  return Object.hasOwn(pages, key) ? key : 'dashboard';
}

function setMenu(open) {
  menuOpen = open;
  nav.classList.toggle('nav-open', open);
  const button = top.querySelector('[data-action="menu"]');
  button.setAttribute('aria-expanded', String(open));
  button.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
}

function render() {
  const page = recovery ? 'data' : route();
  const theme = state?.theme ?? 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#111624' : '#f6f8fb';
  document.title = `${pages[page][0]} | ProjectHub`;
  nav.innerHTML = sidebar(page, theme, Boolean(recovery));
  top.innerHTML = topbar(page, Boolean(recovery));
  setMenu(menuOpen);
  if (recovery) {
    main.innerHTML = recoveryView(recovery, recovery instanceof DivergentSnapshots);
    return;
  }
  const displayState = restoredAt && (page === 'history' || page === 'dashboard')
    ? { ...state, activities: [{ type: 'import', time: restoredAt, text: 'Backup do ProjectHub importado' }, ...state.activities] }
    : state;
  main.innerHTML = views[page](displayState, filters, anchor);
}

function notify(message, error = false) {
  clearTimeout(noticeTimeout);
  notice.textContent = message;
  notice.className = error ? 'toast toast-error' : 'toast';
  noticeTimeout = setTimeout(() => {
    notice.className = '';
    notice.textContent = '';
  }, 5200);
}

function resetMissingFilters() {
  for (const key of ['project', 'roadmapProject']) {
    if (filters[key] && !state.projects.some(item => item.id === filters[key])) delete filters[key];
  }
}

async function commit(write) {
  if (loading || saving) throw new Error('Aguarde a operação de armazenamento em curso.');
  saving = true;
  const submit = dialog.open && dialog.querySelector('[type="submit"], [data-action="confirm"]');
  const label = submit ? submit.textContent : '';
  if (submit) {
    dialog.setAttribute('aria-busy', 'true');
    submit.textContent = 'Salvando…';
  }
  try {
    applySnapshot(await write());
    // A legacy client can write after the IndexedDB comparison and before oncomplete.
    await readWorkspace();
    changes?.postMessage('changed');
  } finally {
    if (submit) {
      dialog.removeAttribute('aria-busy');
      submit.textContent = label;
    }
    saving = false;
    if (legacyRefreshPending) setTimeout(refreshLegacy, 0);
  }
}

async function persist(next, options) {
  if (next !== state) await commit(() => store.write(next, options));
}

function refreshAfterEdit(message) {
  const scrollAreas = [...main.querySelectorAll('.table-wrap, .kanban-board')];
  const offsets = scrollAreas.map(area => area.scrollLeft);
  render();
  main.querySelectorAll('.table-wrap, .kanban-board').forEach((area, index) => {
    area.scrollLeft = offsets[index] || 0;
  });
  if (message) {
    if (recovery instanceof DivergentSnapshots) {
      notify('Gravação confirmada no IndexedDB. A cópia legada mudou.', true);
    } else {
      notify(message);
    }
  }
}

async function move(itemId, status) {
  try {
    await persist(moveTask(state, itemId, status));
    refreshAfterEdit('Status da tarefa atualizado.');
    const moved = main.querySelector(`select[data-move="${itemId}"]`);
    if (moved) moved.focus();
    else main.focus();
  } catch (error) {
    refreshAfterEdit();
    notify(error.message, true);
  }
}

function showDialog(title, content, origin = document.activeElement) {
  if (!dialog.open) dialogOrigin = origin;
  dialog.innerHTML = `<header class="modal-header"><h2 id="dialog-title">${title}</h2>
    <button class="icon-button" type="button" data-action="close" aria-label="Fechar">${icon('close', 20)}</button></header>${content}`;
  if (!dialog.open) dialog.showModal();
  (dialog.querySelector('[autofocus]') || dialog.querySelector('button')).focus();
}

function restoreFocus() {
  if (dialogOrigin?.isConnected) dialogOrigin.focus();
  else if (!dialog.open) main.focus();
}

function openEditor(entity, itemId, status) {
  const isProject = entity === 'project';
  const entries = isProject ? state.projects : state.tasks;
  const existing = itemId ? entries.find(item => item.id === itemId) : undefined;
  if (itemId && !existing) return;
  if (!isProject && !state.projects.length) {
    showDialog('Crie um projeto primeiro', `<div class="modal-body">Cada tarefa faz parte de um projeto.</div>
      <div class="modal-footer"><div class="modal-actions"><button class="button secondary" data-action="close" autofocus>Cancelar</button><button class="button primary" data-action="new-project">Novo projeto</button></div></div>`);
    return;
  }
  const item = existing || (isProject ? { type: 'personal', color: 'indigo', status: 'planned', priority: 'medium' } : {
    projectId: filters.project || state.projects[0].id, status: status || 'todo', priority: 'medium', subtasks: [],
  });
  pendingConfirm = undefined;
  const title = existing ? (isProject ? 'Editar projeto' : 'Editar tarefa') : (isProject ? 'Novo projeto' : 'Nova tarefa');
  showDialog(title, editorContent(entity, item, state.projects));
}

function confirmAction(title, description, label, action, destructive = false) {
  pendingConfirm = action;
  showDialog(title, `<div class="modal-body"><p>${description}</p><p class="form-error" role="alert" hidden></p></div>
    <div class="modal-footer"><div class="modal-actions"><button class="button secondary" data-action="close" autofocus>Cancelar</button>
    <button class="button ${destructive ? 'danger' : 'primary'}" data-action="confirm">${label}</button></div></div>`);
}

function askDelete() {
  const form = dialog.querySelector('#record-form');
  const { entity, id } = form.dataset;
  const project = entity === 'project';
  const item = (project ? state.projects : state.tasks).find(entry => entry.id === id);
  if (!item) return;
  const count = state.tasks.filter(task => task.projectId === id).length;
  const description = `Você está prestes a excluir <strong>${escape(item.title)}</strong>.` +
    (project && count ? ` A exclusão também remove ${count} ${count === 1 ? 'tarefa vinculada' : 'tarefas vinculadas'} e suas subtarefas.` : '');
  confirmAction(project ? 'Excluir projeto' : 'Excluir tarefa', description, 'Excluir', async () => {
    await persist(deleteRecord(state, entity, id));
    return project ? 'Projeto excluído.' : 'Tarefa excluída.';
  }, true);
}

async function saveForm(form) {
  if (saving) return;
  const entity = form.dataset.entity;
  const data = Object.fromEntries(new FormData(form));
  data.id = form.dataset.id || newId();
  if (entity === 'task') {
    data.subtasks = [...form.querySelectorAll('[data-subtask]')].map(row => ({
      id: row.dataset.subtask, title: row.querySelector('[type="text"]').value,
      done: row.querySelector('[type="checkbox"]').checked,
    }));
  }
  try {
    await persist(saveRecord(state, entity, data));
    refreshAfterEdit(entity === 'project' ? 'Projeto salvo.' : 'Tarefa salva.');
    dialog.close();
  } catch (error) {
    modalError(error.message);
  }
}

function modalError(message) {
  const error = dialog.querySelector('.form-error');
  error.textContent = message;
  error.hidden = false;
}

function openSearch() {
  if (dialog.open || !state || recovery) return;
  showDialog('Buscar no ProjectHub', `<div class="modal-body"><label class="search-field">${icon('search', 18)}
    <input id="global-search" type="search" placeholder="Buscar projetos e tarefas" aria-label="Buscar projetos e tarefas" autofocus></label>
    <div id="search-results" class="search-content" aria-live="polite">${searchResults(state, '')}</div></div>`);
}

function download(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportData() {
  download(serialize(state), `projecthub-${localDate()}.json`, 'application/json');
  notify('Backup exportado.');
}

function exportOriginal(raw = recovery.raw, label = 'original') {
  const name = `projecthub-${label}-${localDate()}`;
  // Blob's UTF-8 encoding replaces isolated surrogates. Preserve those code units in UTF-16LE.
  if (/[\uD800-\uDFFF]/u.test(raw)) {
    const bytes = new ArrayBuffer(raw.length * 2);
    const view = new DataView(bytes);
    for (let index = 0; index < raw.length; index++) view.setUint16(index * 2, raw.charCodeAt(index), true);
    download(bytes, name + '.utf16le', 'application/octet-stream');
  } else {
    download(raw, name + (label === 'original' ? '.txt' : '.json'), 'application/octet-stream');
  }
  notify('Cópia dos dados originais baixada.');
}

function chooseConflictCopy(source) {
  const conflict = recovery;
  const label = source === 'current' ? 'IndexedDB' : 'localStorage';
  confirmAction('Resolver divergência', `A cópia do ${label} será usada como espaço de trabalho. Exporte as duas cópias antes de continuar.`, 'Confirmar escolha', async () => {
    await commit(() => store.resolve(conflict, source));
    return 'Cópia selecionada.';
  }, true);
}

async function chooseBackup(file) {
  if (!file) return;
  const context = recovery;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new Error('O backup excede 5 MB.');
    const prepared = importBackup(decodeBackup(await file.arrayBuffer()));
    if (context !== recovery || loading || saving) throw new Error('Os dados mudaram. Selecione o backup novamente.');
    const { projects, tasks } = prepared.state;
    const conflict = context instanceof DivergentSnapshots;
    const warning = conflict
      ? 'O arquivo passará a ser o espaço de trabalho. Exporte as duas cópias antes de continuar.'
      : (context ? 'A importação substituirá os dados ilegíveis deste navegador.'
        : 'A importação substituirá os dados deste navegador.');
    confirmAction('Importar backup', `O arquivo inclui <strong>${projects.length} projeto(s)</strong> e <strong>${tasks.length} tarefa(s)</strong>. ${warning}`, 'Importar e substituir', async () => {
      await commit(() => conflict ? store.resolve(context, 'backup', prepared) : store.restore(prepared));
      return 'Backup importado.';
    }, Boolean(context));
  } catch (error) {
    notify(error.message, true);
  }
}

async function handleAction(button) {
  if (loading || saving) return;
  const { action, id, status } = button.dataset;
  switch (action) {
    case 'new-project': openEditor('project'); break;
    case 'new-task': openEditor('task', undefined, status); break;
    case 'edit-project': openEditor('project', id); break;
    case 'edit-task': openEditor('task', id); break;
    case 'ask-delete': askDelete(); break;
    case 'close': dialog.close(); break;
    case 'confirm': {
      try {
        const message = await pendingConfirm();
        refreshAfterEdit(message);
        dialog.close();
      } catch (error) {
        modalError(error.message);
      }
      break;
    }
    case 'add-subtask': {
      const list = dialog.querySelector('#subtask-list');
      if (list.children.length >= 50) {
        modalError('Cada tarefa pode ter até 50 subtarefas.');
        break;
      }
      list.insertAdjacentHTML('beforeend', subtaskRow({ id: newId(), title: '', done: false }));
      list.lastElementChild.querySelector('[type="text"]').focus();
      break;
    }
    case 'remove-subtask': {
      const row = button.closest('[data-subtask]');
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      (next?.querySelector('[type="text"]') || dialog.querySelector('[data-action="add-subtask"]')).focus();
      break;
    }
    case 'project-tasks':
      filters.project = id;
      delete filters.taskStatus;
      delete filters.taskPriority;
      delete filters.due;
      if (route() === 'tasks') render();
      else location.hash = 'tasks';
      break;
    case 'theme':
      await persist({ ...state, theme: state.theme === 'dark' ? 'light' : 'dark' });
      render();
      nav.querySelector('[data-action="theme"]').focus();
      break;
    case 'history': location.hash = 'history'; break;
    case 'search': openSearch(); break;
    case 'menu':
      setMenu(!menuOpen);
      if (menuOpen) nav.querySelector('a[aria-current="page"]').focus();
      break;
    case 'roadmap-prev':
    case 'roadmap-next':
      anchor.setDate(1);
      anchor.setMonth(anchor.getMonth() + (action === 'roadmap-prev' ? -1 : 1));
      render();
      (main.querySelector(`[data-action="${action}"]:enabled`) || main.querySelector('#roadmap-month')).focus();
      break;
    case 'roadmap-today':
      anchor = new Date();
      render();
      main.querySelector('[data-action="roadmap-today"]').focus();
      break;
    case 'choose-file': backupFile.click(); break;
    case 'export': exportData(); break;
    case 'export-original': exportOriginal(); break;
    case 'export-current': exportOriginal(recovery.currentRaw, 'indexeddb'); break;
    case 'export-legacy': exportOriginal(recovery.legacyRaw, 'localstorage'); break;
    case 'use-current': chooseConflictCopy('current'); break;
    case 'use-legacy': chooseConflictCopy('legacy'); break;
    case 'retry-storage': await loadWorkspace(); main.focus(); break;
    case 'clear-workspace':
      confirmAction('Limpar espaço de trabalho', 'Todos os projetos, tarefas, subtarefas e atividades serão excluídos deste navegador.', 'Limpar dados', async () => {
        await persist(clearWorkspace(state), { clearRestoration: true });
        return 'Espaço de trabalho limpo.';
      }, true);
      break;
  }
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  try {
    if (button) await handleAction(button);
    if (event.target.closest('.sidebar a') && menuOpen) {
      setMenu(false);
      top.querySelector('[data-action="menu"]').focus();
    }
  } catch (error) {
    notify(error.message, true);
  }
});

document.addEventListener('change', event => {
  if (event.target.id === 'roadmap-month') {
    const field = event.target;
    if (!field.value || !field.validity.valid) {
      field.value = localDate(anchor).slice(0, 7);
      return;
    }
    anchor = new Date(field.value + '-01T12:00:00');
    render();
    main.querySelector('#roadmap-month').focus();
    return;
  }
  const { filter, move: itemId } = event.target.dataset;
  if (filter) {
    filters[filter] = event.target.value;
    render();
    main.querySelector(`[data-filter="${filter}"]`).focus();
  }
  if (itemId) move(itemId, event.target.value);
});

dialog.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'record-form') saveForm(event.target);
});

dialog.addEventListener('input', event => {
  if (event.target.id === 'global-search') {
    dialog.querySelector('#search-results').innerHTML = searchResults(state, event.target.value);
  } else {
    const error = dialog.querySelector('.form-error');
    if (error) error.hidden = true;
  }
});

dialog.addEventListener('cancel', event => {
  if (saving) event.preventDefault();
});

dialog.addEventListener('close', () => {
  pendingConfirm = undefined;
  restoreFocus();
});

backupFile.addEventListener('change', () => {
  const file = backupFile.files[0];
  backupFile.value = '';
  chooseBackup(file);
});

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openSearch();
  }
  if (event.key === 'Escape' && !dialog.open && menuOpen) {
    setMenu(false);
    top.querySelector('[data-action="menu"]').focus();
  }
});

main.addEventListener('dragstart', event => {
  const card = event.target.closest('[data-task]');
  if (!card) return;
  draggedTask = card.dataset.task;
  event.dataTransfer.setData('text/plain', draggedTask);
  event.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
});

function cleanDrag() {
  draggedTask = undefined;
  main.querySelectorAll('.dragging, .drop-target').forEach(element => element.classList.remove('dragging', 'drop-target'));
}

main.addEventListener('dragover', event => {
  const column = event.target.closest('[data-column]');
  if (!draggedTask || !column) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  main.querySelector('.drop-target')?.classList.remove('drop-target');
  column.classList.add('drop-target');
});

main.addEventListener('dragleave', event => {
  const column = event.target.closest('[data-column]');
  if (column && !column.contains(event.relatedTarget)) column.classList.remove('drop-target');
});

main.addEventListener('drop', event => {
  const column = event.target.closest('[data-column]');
  if (!draggedTask || !column) return;
  event.preventDefault();
  const itemId = draggedTask;
  cleanDrag();
  if (state.tasks.find(task => task.id === itemId)?.status !== column.dataset.column) {
    move(itemId, column.dataset.column);
  }
});
main.addEventListener('dragend', cleanDrag);

window.addEventListener('hashchange', () => {
  if (location.hash === '#main') {
    main.focus();
    return;
  }
  if (!state && !recovery) return;
  if (dialog.open && !saving) dialog.close();
  menuOpen = false;
  render();
  window.scrollTo(0, 0);
  main.focus();
});

function workspaceChanged() {
  if (dialog.open || saving) {
    notify('Os dados mudaram em outra aba. Feche o editor e atualize a página.', true);
    return;
  }
  void loadWorkspace();
}

async function refreshLegacy() {
  if (!legacyRefreshPending || loading || saving) return;
  legacyRefreshPending = false;
  if (dialog.open) {
    dialog.close();
    notify('Os dados legados mudaram. A operação aberta foi cancelada.', true);
  }
  await loadWorkspace();
  if (recovery instanceof DivergentSnapshots) main.focus();
}

function legacyChanged() {
  legacyRefreshPending = true;
  void refreshLegacy();
}

changes?.addEventListener('message', workspaceChanged);
window.addEventListener('storage', event => {
  if (event.key === STORAGE_KEY || event.key === null) legacyChanged();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) legacyChanged();
});

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});

void loadWorkspace();
