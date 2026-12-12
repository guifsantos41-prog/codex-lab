import {
  ACTIVITY_TYPES, COLORS, dashboard, localDate, overdue, PRIORITIES,
  progress, PROJECT_STATUS, TASK_STATUS, TYPES,
} from './model.js';
import { icon } from './icons.js';

export const pages = {
  dashboard: ['Visão geral', 'grid'],
  projects: ['Projetos', 'folder'],
  tasks: ['Tarefas', 'checkSquare'],
  kanban: ['Kanban', 'kanban'],
  roadmap: ['Roadmap', 'roadmap'],
  history: ['Atividades', 'history'],
  data: ['Dados e backup', 'database'],
};

export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
const dateFull = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit' });
const numberFormat = new Intl.NumberFormat('pt-BR');
const number = value => numberFormat.format(value);
const shortDate = value => value ? dateFormat.format(new Date(value + 'T12:00:00')).replace('.', '') : 'Sem prazo';

export function sidebar(route, theme, recovery) {
  const nav = ([key, [label, glyph]]) => `<a class="nav-link" href="#${key}" ${key === route ? 'aria-current="page"' : ''}>${icon(glyph, 19)}<span>${label}</span></a>`;
  return `<a class="brand" href="#dashboard"><span class="brand-icon">${icon('logo', 23)}</span><span>Project<span>Hub</span></span></a>
    <nav aria-label="Navegação principal"><p class="nav-label">ESPAÇO DE TRABALHO</p>
      ${recovery ? '' : Object.entries(pages).slice(0, 6).map(nav).join('')}
      <p class="nav-label nav-secondary">PREFERÊNCIAS</p>
      ${nav(['data', pages.data])}
      <button class="nav-link" data-action="theme" ${recovery ? 'disabled' : ''} aria-pressed="${theme === 'dark'}">${icon(theme === 'dark' ? 'sun' : 'moon', 19)}<span>${theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span></button>
    </nav>
    <div class="workspace-label"><span class="workspace-avatar">PH</span><span><strong>Meu espaço</strong><small>Armazenamento local</small></span></div>`;
}

export function topbar(route, recovery) {
  return `<div class="breadcrumb"><button class="icon-button mobile-menu" data-action="menu" aria-label="Abrir menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button><span class="breadcrumb-root">Meu espaço</span>${icon('chevron', 13)}<strong>${pages[route][0]}</strong></div>
    ${recovery ? '' : `<div class="top-tools"><button class="search-trigger" data-action="search" aria-label="Buscar projetos e tarefas">${icon('search', 17)}<span>Buscar...</span><kbd>Ctrl K</kbd></button>
    <button class="icon-button top-history" data-action="history" aria-label="Histórico de atividades" title="Histórico de atividades">${icon('history', 20)}</button>
    <span class="top-avatar" aria-label="Meu espaço">PH</span></div>`}`;
}

export function primary(label, action, extra = '') {
  return `<button class="button primary" data-action="${action}" ${extra}>${icon('plus', 18)}${label}</button>`;
}

function header(title, caption, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${caption}</p></div>${action}</div>`;
}

function empty(title, description, glyph = 'folder') {
  return `<div class="empty"><span>${icon(glyph, 23)}</span><strong>${title}</strong><p>${description}</p></div>`;
}

function statusBadge(status, statuses) {
  return `<span class="badge status-${status}"><i></i>${statuses[status]}</span>`;
}

function priority(item) {
  return `<span class="priority priority-${item.priority}">${icon('flag', 14)}${PRIORITIES[item.priority]}</span>`;
}

function dueDate(item) {
  return `<span class="date ${overdue(item) ? 'late' : ''}">${icon('calendar', 15)}${shortDate(item.due)}${overdue(item) ? ' · Atrasado' : ''}</span>`;
}

function projectGlyph(project) {
  const glyphs = { 'project-1': 'globe', 'project-2': 'wallet', 'project-3': 'megaphone', 'project-4': 'spark' };
  return Object.hasOwn(glyphs, project.id) ? glyphs[project.id] : 'folder';
}

function projectCard(project, tasks, compact = false) {
  const stats = progress(tasks);
  return `<article class="panel project-card color-${project.color}">
    <div class="project-card-head"><span class="project-icon">${icon(projectGlyph(project), 21)}</span>${statusBadge(project.status, PROJECT_STATUS)}</div>
    <h3><button class="title-button" data-action="project-tasks" data-id="${project.id}">${escape(project.title)}</button></h3>
    <p class="project-description">${escape(project.description || TYPES[project.type])}</p>
    <div class="progress-label"><span>Progresso</span><strong>${stats.percent}%</strong></div>
    <progress max="100" value="${stats.percent}" aria-label="Progresso de ${escape(project.title)}">${stats.percent}%</progress>
    <div class="project-meta"><span>${icon('checkSquare', 15)}${stats.done}/${stats.total} tarefas</span>
      ${compact ? `<button class="icon-button small" data-action="edit-project" data-id="${project.id}" aria-label="Editar ${escape(project.title)}">${icon('more', 18)}</button>` : dueDate(project)}</div>
    ${compact ? '' : `<div class="project-actions"><span class="muted">${TYPES[project.type]} · ${priority(project)}</span><button class="button secondary small-button" data-action="edit-project" data-id="${project.id}">${icon('edit', 15)}Editar</button></div>`}
  </article>`;
}

const eventIcons = { create: 'plus', edit: 'edit', delete: 'trash', move: 'circleCheck', import: 'upload' };
function activityList(activities) {
  return activities.length ? `<ul class="activity-list">${activities.map(activity => `
    <li><span class="activity-icon event-${activity.type}">${icon(eventIcons[activity.type], 16)}</span>
      <div><strong>${escape(activity.text)}</strong><time datetime="${activity.time}">${dateFull.format(new Date(activity.time))}</time></div></li>`).join('')}</ul>` : empty('Nenhuma atividade', 'As atualizações dos projetos e tarefas aparecem aqui.', 'history');
}

function statCard({ glyph, color, label, value, caption }) {
  return `<article class="panel metric color-${color}"><span class="metric-icon">${icon(glyph, 21)}</span>
    <p>${label}</p><strong>${number(value)}</strong><small>${caption}</small></article>`;
}

function hero(state) {
  const today = localDate();
  const next = state.tasks.reduce((earliest, task) => {
    if (task.status === 'done' || !task.due || task.due < today) return earliest;
    return !earliest || task.due < earliest.due ? task : earliest;
  }, null);
  const project = next && state.projects.find(item => item.id === next.projectId);
  return `<section class="hero">
      <div class="hero-content"><span class="hero-eyebrow">${icon('calendar', 15)} PRÓXIMA ENTREGA</span>
      <h2>${next ? escape(next.title) : 'Nenhum prazo próximo'}</h2>
      <p>${next ? `${escape(project.title)} · ${next.due === today ? 'Vence hoje' : `Prazo em ${shortDate(next.due)}`}` : 'Adicione prazos às tarefas para acompanhar as próximas entregas.'}</p>
      ${next ? `<button class="hero-link" data-action="edit-task" data-id="${next.id}">Abrir tarefa ${icon('arrow', 16)}</button>` : `<a class="hero-link" href="#kanban">Abrir Kanban ${icon('arrow', 16)}</a>`}</div>
      <div class="hero-art" aria-hidden="true">
        <div class="orbit orbit-outer"></div><div class="orbit orbit-inner"></div>
        <span class="art-spark spark-one">+</span><span class="art-spark spark-two">+</span><span class="art-dot"></span>
        <div class="art-card art-back"><i></i><i></i><i></i></div>
        <div class="art-card art-front"><div class="art-header"><span>${icon('kanban', 20)}</span><div><i></i><i></i></div><b>···</b></div>
        <div class="art-columns"><div><i></i><div><b></b><i></i><i></i></div><div><b></b><i></i></div></div><div><i></i><div><b></b><i></i><i></i></div></div><div><i></i><div><b></b><i></i></div></div></div></div>
        <span class="art-check">${icon('circleCheck', 25)}</span>
      </div>
    </section>`;
}

export function dashboardView(state) {
  const stats = dashboard(state);
  const metrics = [
    { glyph: 'folder', color: 'indigo', label: 'Projetos ativos', value: stats.active, caption: `${number(state.projects.length)} no total` },
    { glyph: 'stack', color: 'blue', label: 'Tarefas totais', value: stats.total, caption: `${number(stats.counts.doing)} em andamento` },
    { glyph: 'circleCheck', color: 'teal', label: 'Concluídas', value: stats.done, caption: `${stats.percent}% de conclusão` },
    { glyph: 'clock', color: 'orange', label: 'Tarefas atrasadas', value: stats.overdue, caption: stats.overdue ? 'Precisam de atenção' : 'Todos os prazos em dia' },
  ];
  const projects = state.projects.slice(0, 3);
  return `${header('Visão geral', 'Acompanhe a evolução de todos os seus projetos.', primary('Novo projeto', 'new-project'))}
    ${hero(state)}
    <section class="metrics" aria-label="Indicadores executivos">${metrics.map(statCard).join('')}</section>
    <div class="dashboard-columns">
      <section><div class="section-heading"><h2>Projetos em destaque</h2><a href="#projects">Ver todos ${icon('arrow', 16)}</a></div>
       ${projects.length ? `<div class="project-grid dashboard-grid">${projects.map(project => projectCard(project, state.tasks.filter(task => task.projectId === project.id), true)).join('')}</div>` : empty('Nenhum projeto cadastrado', 'Crie um projeto para acompanhar seu progresso.')}</section>
      <section><div class="section-heading"><h2>Atividade recente</h2><a href="#history" aria-label="Ver todas as atividades">${icon('arrow', 17)}</a></div><div class="panel activity-panel">${activityList(state.activities.slice(0, 4))}</div></section>
    </div>`;
}

export function options(choices, selected) {
  return Object.entries(choices).map(([key, label]) => `<option value="${escape(key)}" ${key === selected ? 'selected' : ''}>${escape(label)}</option>`).join('');
}

function selectFilter(label, key, choices, selected) {
  return `<label class="filter-label"><span>${label}</span><select data-filter="${key}">${options(choices, selected)}</select></label>`;
}

const projectChoices = projects => Object.fromEntries(projects.map(project => [project.id, project.title]));

export function projectsView(state, filters) {
  const projects = state.projects.filter(item =>
    (!filters.projectStatus || item.status === filters.projectStatus) &&
    (!filters.type || item.type === filters.type) &&
    (!filters.projectPriority || item.priority === filters.projectPriority));
  return `${header('Projetos', 'Organize suas iniciativas pessoais e empresariais.', primary('Novo projeto', 'new-project'))}
    <div class="panel filters">
      ${selectFilter('Status', 'projectStatus', { '': 'Todos os status', ...PROJECT_STATUS }, filters.projectStatus)}
      ${selectFilter('Categoria', 'type', { '': 'Todas as categorias', ...TYPES }, filters.type)}
      ${selectFilter('Prioridade', 'projectPriority', { '': 'Todas as prioridades', ...PRIORITIES }, filters.projectPriority)}
    </div>
    ${projects.length ? `<div class="project-grid">${projects.map(item => projectCard(item, state.tasks.filter(task => task.projectId === item.id))).join('')}</div>` : empty('Nenhum projeto encontrado', 'Crie um projeto ou ajuste os filtros.')}`;
}

function taskFilters(state, filters, kanban) {
  return `<div class="panel filters">
    ${selectFilter('Projeto', 'project', { '': 'Todos os projetos', ...projectChoices(state.projects) }, filters.project)}
    ${kanban ? '' : selectFilter('Status', 'taskStatus', { '': 'Todos os status', ...TASK_STATUS }, filters.taskStatus)}
    ${selectFilter('Prioridade', 'taskPriority', { '': 'Todas as prioridades', ...PRIORITIES }, filters.taskPriority)}
    ${selectFilter('Prazo', 'due', { '': 'Todos os prazos', late: 'Atrasadas', today: 'Vencem hoje', none: 'Sem prazo' }, filters.due)}
    </div>`;
}

function matchesDue(task, filter) {
  if (filter === 'late') return overdue(task);
  if (filter === 'today') return task.due === localDate();
  if (filter === 'none') return !task.due;
  return true;
}

function matchingTasks(state, filters, kanban) {
  return state.tasks.filter(item =>
    (!filters.project || item.projectId === filters.project) &&
    (kanban || !filters.taskStatus || item.status === filters.taskStatus) &&
    (!filters.taskPriority || item.priority === filters.taskPriority) &&
    matchesDue(item, filters.due));
}

function subprogress(task) {
  return task.subtasks.length
    ? `<span class="muted subprogress">${icon('checkSquare', 14)}${task.subtasks.filter(item => item.done).length}/${task.subtasks.length} subtarefas</span>`
    : '';
}

function taskRows(tasks, projectMap) {
  return tasks.map(task => `<tr>
    <td><button class="title-button" data-action="edit-task" data-id="${task.id}">${escape(task.title)}</button>${subprogress(task)}</td>
    <td><span class="project-text color-${projectMap[task.projectId].color}"><i></i>${escape(projectMap[task.projectId].title)}</span></td>
    <td>${statusBadge(task.status, TASK_STATUS)}</td><td>${priority(task)}</td><td>${dueDate(task)}</td>
    <td><button class="icon-button small" data-action="edit-task" data-id="${task.id}" aria-label="Editar ${escape(task.title)}">${icon('edit', 17)}</button></td></tr>`).join('');
}

export function tasksView(state, filters) {
  const tasks = matchingTasks(state, filters, false);
  const projects = Object.fromEntries(state.projects.map(project => [project.id, project]));
  return `${header('Tarefas', 'Gerencie as entregas e os próximos passos de cada projeto.', primary('Nova tarefa', 'new-task'))}
    ${taskFilters(state, filters, false)}
    ${tasks.length ? `<div class="panel table-wrap" tabindex="0" aria-label="Lista de tarefas"><table><thead><tr><th scope="col">Tarefa</th><th scope="col">Projeto</th><th scope="col">Status</th><th scope="col">Prioridade</th><th scope="col">Prazo</th><th scope="col">Editar</th></tr></thead><tbody>${taskRows(tasks, projects)}</tbody></table></div>` :
    empty('Nenhuma tarefa encontrada', 'Adicione uma tarefa a um projeto ou ajuste os filtros.', 'checkSquare')}`;
}

function kanbanCard(task, project) {
  return `<article class="panel task-card" draggable="true" data-task="${task.id}">
    <span class="project-text color-${project.color}"><i></i>${escape(project.title)}</span>
    <h3><button class="title-button" data-action="edit-task" data-id="${task.id}">${escape(task.title)}</button></h3>
    ${subprogress(task)}
    <div class="task-card-meta">${priority(task)}${dueDate(task)}</div>
    <label class="kanban-move"><span class="sr-only">Mover ${escape(task.title)}</span><select data-move="${task.id}">${options(TASK_STATUS, task.status)}</select></label>
    </article>`;
}

export function kanbanView(state, filters) {
  const tasks = matchingTasks(state, filters, true);
  const projects = Object.fromEntries(state.projects.map(project => [project.id, project]));
  return `${header('Kanban', 'Arraste os cartões ou use o seletor para mudar o status.', primary('Nova tarefa', 'new-task'))}
    ${taskFilters(state, filters, true)}
    <div class="kanban-board" role="region" aria-label="Quadro Kanban" tabindex="0">${Object.entries(TASK_STATUS).map(([status, label]) => {
      const cards = tasks.filter(task => task.status === status);
      return `<section class="kanban-column" data-column="${status}" aria-label="${label}">
        <div class="column-header"><h2>${statusBadge(status, TASK_STATUS)}</h2><span class="column-count">${number(cards.length)}</span>
        <button class="icon-button small" data-action="new-task" data-status="${status}" aria-label="Adicionar tarefa em ${label}">${icon('plus', 18)}</button></div>
        ${cards.map(item => kanbanCard(item, projects[item.projectId])).join('')}
        ${cards.length ? '' : '<p class="empty-column">Nenhuma tarefa</p>'}
      </section>`;
    }).join('')}</div>`;
}

export function roadmapMonths(anchor, count = 6) {
  return Array.from({ length: count }, (_, index) => {
    const month = new Date(anchor);
    month.setDate(1);
    month.setMonth(month.getMonth() + index);
    return { key: localDate(month).slice(0, 7), label: monthFormat.format(month) };
  });
}

export function itemMonths(item, months) {
  const first = (item.start || item.due).slice(0, 7);
  const last = (item.due || item.start).slice(0, 7);
  return months.map(month => Boolean(first && month.key >= first && month.key <= last));
}

function roadmapRow(item, project, months) {
  const projectRow = item === project;
  const cells = itemMonths(item, months);
  const caption = [item.start, item.due].filter(Boolean).map(shortDate).join(' → ') || 'Sem datas';
  return `<tr class="${projectRow ? 'timeline-project' : 'timeline-task'} color-${project.color}">
    <th scope="row"><button class="title-button" data-action="edit-${projectRow ? 'project' : 'task'}" data-id="${item.id}">${escape(item.title)}</button><small>${caption}</small></th>
    ${cells.map((marked, index) => `<td>${marked ? `<span class="timeline-bar ${cells[index - 1] ? '' : 'bar-start'} ${cells[index + 1] ? '' : 'bar-end'}"><span class="sr-only">Programado</span></span>` : ''}</td>`).join('')}</tr>`;
}

export function roadmapView(state, filters, anchor) {
  const months = roadmapMonths(anchor);
  const projects = state.projects.filter(item => !filters.roadmapProject || item.id === filters.roadmapProject);
  return `${header('Roadmap', 'Visualize as datas de início e os prazos de projetos e tarefas.')}
    <div class="panel filters roadmap-filters">${selectFilter('Projeto', 'roadmapProject', { '': 'Todos os projetos', ...projectChoices(state.projects) }, filters.roadmapProject)}
      <div class="timeline-controls"><button class="icon-button" data-action="roadmap-prev" aria-label="Mês anterior" ${months[0].key <= '0001-01' ? 'disabled' : ''}>${icon('left', 18)}</button>
      <input id="roadmap-month" type="month" aria-label="Primeiro mês do roadmap" min="0001-01" max="9999-07" value="${months[0].key}">
      <button class="button secondary small-button" data-action="roadmap-today">Hoje</button><button class="icon-button" data-action="roadmap-next" aria-label="Próximo mês" ${months[0].key >= '9999-07' ? 'disabled' : ''}>${icon('arrow', 18)}</button></div></div>
    ${projects.length ? `<div class="panel table-wrap" tabindex="0" aria-label="Linha do tempo"><table class="timeline"><thead><tr><th scope="col">Projeto / tarefa</th>${months.map(month => `<th scope="col" ${month.key === localDate().slice(0, 7) ? 'class="current-month"' : ''}>${month.label}</th>`).join('')}</tr></thead>
      <tbody>${projects.map(project => roadmapRow(project, project, months) + state.tasks.filter(task => task.projectId === project.id).map(task => roadmapRow(task, project, months)).join('')).join('')}</tbody></table></div>` :
    empty('Nenhum projeto no roadmap', 'Adicione um projeto para começar a planejar.', 'roadmap')}`;
}

export function historyView(state, filters) {
  const entries = state.activities.filter(item => !filters.event || item.type === filters.event);
  return `${header('Atividades', 'Consulte o histórico de alterações do seu espaço de trabalho.')}
    <div class="panel filters">${selectFilter('Tipo de atividade', 'event', { '': 'Todas as atividades', ...ACTIVITY_TYPES }, filters.event)}</div>
    <div class="panel activity-panel history-panel">${activityList(entries)}</div>`;
}

export function recoveryView(recovery, divergent) {
  if (divergent) {
    return `${header('Recuperação de dados', 'O navegador tem duas cópias do espaço de trabalho.')}
      <section class="panel backup-card">
        <p role="alert">Há versões divergentes no IndexedDB e no localStorage. As alterações estão bloqueadas.</p>
        <p>Baixe as duas cópias. Depois, confirme qual deve ser usada ou importe um backup revisado por você.</p>
        ${typeof recovery.currentRaw === 'string' ? '<button class="button secondary" data-action="export-current">Baixar cópia do IndexedDB</button>' : ''}
        <button class="button secondary" data-action="export-legacy">Baixar cópia do localStorage</button>
        ${recovery.canUseCurrent ? '<button class="button secondary" data-action="use-current">Usar cópia do IndexedDB</button>' : ''}
        ${recovery.canUseLegacy ? '<button class="button secondary" data-action="use-legacy">Usar cópia do localStorage</button>' : ''}
        <button class="button primary" data-action="choose-file">Restaurar um backup</button>
        <button class="button secondary" data-action="retry-storage">Tentar ler novamente</button>
      </section>`;
  }
  const { replaceable, raw } = recovery;
  return `${header('Recuperação de dados', 'Os dados locais não puderam ser lidos.')}
    <section class="panel backup-card">
      <p role="alert">Os dados locais estão em modo de recuperação. As alterações estão bloqueadas.</p>
      ${typeof raw === 'string' ? `<button class="button secondary" data-action="export-original">${icon('download', 17)}Baixar dados originais</button>` : ''}
      <button class="button secondary" data-action="retry-storage">Tentar ler novamente</button>
      ${replaceable ? `<button class="button primary" data-action="choose-file">${icon('upload', 17)}Restaurar um backup</button>` : ''}
    </section>`;
}

export function dataView() {
  return `${header('Dados e backup', 'Gerencie os dados armazenados neste navegador.')}
    <div class="backup-grid">
      <section class="panel backup-card"><span class="project-icon color-indigo">${icon('download', 24)}</span><h2>Exportar dados</h2>
        <p>Baixe um backup em JSON com projetos, tarefas, subtarefas, atividades e tema.</p><button class="button primary" data-action="export">${icon('download', 17)}Exportar JSON</button></section>
      <section class="panel backup-card"><span class="project-icon color-teal">${icon('upload', 24)}</span><h2>Importar backup</h2>
        <p>Restaure um backup do ProjectHub. O arquivo substituirá os dados atuais após sua confirmação.</p><button class="button secondary" data-action="choose-file">${icon('upload', 17)}Selecionar arquivo</button></section>
      <section class="panel backup-card"><span class="project-icon color-pink">${icon('trash', 24)}</span><h2>Limpar espaço de trabalho</h2>
        <p>Remova os dados de exemplo ou comece um espaço vazio.</p><button class="button danger-text" data-action="clear-workspace">${icon('trash', 17)}Limpar dados locais</button></section>
    </div>`;
}

export function searchResults(state, query) {
  const term = normalize(query.trim());
  if (!term) return '<p class="muted">Digite para buscar por título ou descrição.</p>';
  const results = [
    ...state.projects.map(item => ({ ...item, kind: 'project', label: 'Projeto' })),
    ...state.tasks.map(item => ({ ...item, kind: 'task', label: 'Tarefa' })),
  ].filter(item => normalize(item.title + ' ' + item.description).includes(term)).slice(0, 30);
  return results.length ? `<ul class="search-results">${results.map(item => `<li><button class="search-result" data-action="edit-${item.kind}" data-id="${item.id}">${icon(item.kind === 'task' ? 'checkSquare' : 'folder', 17)}<span>${escape(item.title)}</span><small>${item.label}</small></button></li>`).join('')}</ul>` : '<p class="muted">Nenhum resultado para esta busca.</p>';
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
}

function field(label, name, value, extra = '') {
  return `<label class="field"><span>${label}</span><input name="${name}" value="${escape(value)}" ${extra}></label>`;
}

function selection(label, name, choices, value) {
  return `<label class="field"><span>${label}</span><select name="${name}" required>${options(choices, value)}</select></label>`;
}

export function editorContent(entity, item, projects) {
  const isProject = entity === 'project';
  return `<form id="record-form" data-entity="${entity}" data-id="${item.id || ''}">
    <div class="modal-body">
      ${field(isProject ? 'Nome do projeto' : 'Título da tarefa', 'title', item.title, 'required maxlength="100" autofocus')}
      <label class="field"><span>Descrição</span><textarea name="description" maxlength="1000" rows="3">${escape(item.description)}</textarea></label>
      <div class="form-grid">
        ${isProject ? selection('Categoria', 'type', TYPES, item.type) : selection('Projeto', 'projectId', projectChoices(projects), item.projectId)}
        ${isProject ? selection('Cor', 'color', COLORS, item.color) : ''}
        ${selection('Status', 'status', isProject ? PROJECT_STATUS : TASK_STATUS, item.status)}
        ${selection('Prioridade', 'priority', PRIORITIES, item.priority)}
        ${field('Data de início', 'start', item.start, 'type="date" min="0001-01-01" max="9999-12-31"')}
        ${field('Prazo', 'due', item.due, 'type="date" min="0001-01-01" max="9999-12-31"')}
      </div>
      ${isProject ? '' : `<fieldset class="subtasks"><legend>Subtarefas</legend><div id="subtask-list">${item.subtasks.map(subtaskRow).join('')}</div><button type="button" class="button secondary small-button" data-action="add-subtask">${icon('plus', 16)}Adicionar subtarefa</button></fieldset>`}
      <p id="form-error" class="form-error" role="alert" hidden></p>
    </div>
    <div class="modal-footer">
      ${item.id ? `<button type="button" class="button danger-text" data-action="ask-delete">${icon('trash', 17)}Excluir</button>` : ''}
      <div class="modal-actions"><button type="button" class="button secondary" data-action="close">Cancelar</button><button type="submit" class="button primary">Salvar ${isProject ? 'projeto' : 'tarefa'}</button></div>
    </div>
  </form>`;
}

export function subtaskRow(item) {
  return `<div class="subtask-row" data-subtask="${item.id}">
    <input type="checkbox" aria-label="Marcar subtarefa como concluída" ${item.done ? 'checked' : ''}>
    <input type="text" aria-label="Título da subtarefa" placeholder="Título da subtarefa" maxlength="120" required value="${escape(item.title)}">
    <button class="icon-button small" type="button" data-action="remove-subtask" aria-label="Remover subtarefa">${icon('close', 17)}</button></div>`;
}
