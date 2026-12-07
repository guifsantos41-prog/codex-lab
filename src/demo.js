import { dateOffset } from './model.js';

const samples = [
  ['Redesign do site', 'Nova experiência para o site institucional, do design à publicação.', 'business', 'active', 'high', 'indigo', -12, 15, [
    ['Mapear fluxos e requisitos', 'done', -8], ['Criar biblioteca de componentes', 'done', -4],
    ['Revisar versão mobile', 'doing', -1], ['Publicar versão final', 'todo', 15],
  ]],
  ['Aplicativo Financeiro', 'Acompanhe gastos, receitas e metas financeiras em um só lugar.', 'personal', 'active', 'medium', 'teal', -16, 25, [
    ['Definir categorias de gastos', 'done', -11], ['Prototipar a tela inicial', 'done', -7],
    ['Implementar gráficos', 'review', 2], ['Configurar importação', 'doing', 8],
    ['Validar relatórios', 'todo', 25],
  ]],
  ['Campanha de Marketing', 'Planejamento e execução da campanha de lançamento.', 'business', 'active', 'high', 'orange', -9, 11, [
    ['Aprovar conceito criativo', 'done', -6], ['Preparar peças da campanha', 'doing', 5], ['Revisar plano de mídia', 'review', 11],
  ]],
  ['Portfólio Pessoal', 'Organização dos cases e atualização do portfólio profissional.', 'personal', 'planned', 'low', 'violet', 10, 35, [
    ['Selecionar projetos', 'todo', 15], ['Escrever estudos de caso', 'todo', 35],
  ]],
];

export function demoState(now = new Date()) {
  const projects = [];
  const tasks = [];
  for (const [index, sample] of samples.entries()) {
    const [title, description, type, status, priority, color, start, due, items] = sample;
    const id = 'project-' + (index + 1);
    projects.push({ id, title, description, type, status, priority, color, start: dateOffset(start, now), due: dateOffset(due, now) });
    for (const [number, item] of items.entries()) {
      const [title, status, due] = item;
      const taskId = id + '-task-' + (number + 1);
      tasks.push({
        id: taskId, projectId: id, title, status, priority, description: '',
        start: dateOffset(due - 3, now), due: dateOffset(due, now),
        subtasks: number === 2 ? [
          { id: taskId + '-sub-1', title: 'Preparar materiais', done: true },
          { id: taskId + '-sub-2', title: 'Validar resultado', done: false },
        ] : [],
      });
    }
  }
  const entries = [
    ['move', 'Implementar gráficos → Em revisão'],
    ['create', 'Projeto criado: Portfólio Pessoal'],
    ['edit', 'Tarefa atualizada: Revisar versão mobile'],
    ['move', 'Aprovar conceito criativo → Concluída'],
  ];
  const activities = entries.map(([type, text], index) => ({
    id: 'activity-' + index, type, text, time: new Date(+now - [25, 180, 1440, 2880][index] * 60000).toISOString(),
  }));
  return { version: 1, projects, tasks, activities, theme: 'light' };
}
