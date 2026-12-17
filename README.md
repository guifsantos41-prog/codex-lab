# ProjectHub

Aplicativo web em português brasileiro para gerenciar projetos pessoais e empresariais. Funciona em um único navegador, com HTML, CSS e módulos JavaScript nativos e sem dependências de produção.

## Execução

Requer Node.js 20 ou superior. Na raiz do `codex-lab`, execute:

```sh
npm start
```

Abra [http://127.0.0.1:3000](http://127.0.0.1:3000) no navegador da máquina que executa o servidor. O endereço padrão escuta apenas nessa máquina. As variáveis `HOST` e `PORT` configuram a interface e a porta quando necessário.

Na primeira abertura aparecem projetos de exemplo. Para iniciar com um espaço vazio, abra **Dados e backup → Limpar dados locais** e confirme. Use **Exportar JSON** para guardar uma cópia antes da limpeza ou para transferir seu espaço a outro navegador.

## Funcionalidades

| Área | O que você pode fazer |
| --- | --- |
| Visão geral | Conferir projetos ativos, tarefas totais, concluídas e atrasadas, próxima entrega, progresso por projeto e atividades recentes. |
| Projetos | Criar, editar e excluir projetos. Filtrar por categoria, prioridade e status. Abrir as tarefas pelo título do projeto. |
| Tarefas | Cadastrar e editar tarefas vinculadas a projetos. Adicionar, renomear, marcar e remover subtarefas no editor. Filtrar por projeto, status, prioridade e prazo. |
| Kanban | Mover tarefas entre quatro colunas por arrastar e soltar ou pelo seletor de status, que funciona com teclado e toque. |
| Roadmap | Visualizar seis meses de projetos e tarefas. Escolher o mês inicial, voltar ao mês atual e filtrar por projeto. Uma única data marca o mês correspondente. |
| Atividades | Consultar e filtrar até 500 atividades, com a última restauração local exibida separadamente. |
| Dados e backup | Exportar ou restaurar dados em JSON e limpar o espaço mediante confirmação. |
| Preferências | Alternar entre tema claro e escuro. Abrir a busca por título ou descrição com `Ctrl+K` ou `⌘K`. |

O progresso de um projeto é calculado pela proporção de tarefas concluídas. O status do projeto pode ser ajustado no editor. Uma tarefa aberta fica atrasada quando o prazo é anterior à data local atual. A exclusão de um projeto também remove as tarefas e subtarefas vinculadas.

## Planejamento e arquitetura

1. Definir o modelo de projetos, tarefas, subtarefas, histórico e preferências, com validação de datas e vínculos.
2. Implementar as telas sobre um único estado, com persistência local, confirmação de operações destrutivas e rotas por fragmento de URL.
3. Validar regras de negócio com Node.js, testar fluxos no navegador e revisar responsividade, teclado e tratamento de dados importados.

| Componente | Responsabilidade |
| --- | --- |
| `index.html` | Estrutura semântica, ponto de entrada e regiões para navegação, diálogos e avisos. |
| `src/model.js` | Validação do esquema v1, operações nos registros, histórico, cálculos do dashboard e JSON. |
| `src/storage.js` | Snapshot e revisão no IndexedDB, leitura do legado `localStorage` e modo de recuperação. |
| `src/app.js` | Eventos da interface, rotas, filtros, confirmação de alterações e atualização das telas. |
| `src/views.js` | Telas, controles, formulários e representação mensal do roadmap. |
| `src/styles.css` e `src/icons.js` | Layout responsivo, estilos dos temas, estados visuais e ícones da interface. |
| `src/demo.js` | Espaço de exemplo usado quando inexiste um estado salvo. |
| `server.mjs` | Servidor HTTP estático em Node.js, com lista de caminhos públicos e cabeçalhos de segurança. |

### Dados e segurança

Cada gravação compara a revisão e persiste o snapshot em uma transação de leitura e escrita do IndexedDB. Aguarde a confirmação da interface antes de recarregar ou fechar a aba. Quando outra aba salva primeiro, a aba que ficou com a revisão obsoleta recebe um conflito e precisa atualizar a página. A interface usa BroadcastChannel para avisos entre abas, quando disponível. O armazenamento pertence à origem e ao perfil do navegador e fica sujeito à cota, às permissões e à retenção do navegador. Os dados não são sincronizados entre dispositivos.

O primeiro acesso lê a chave legada `projecthub.v1` se ainda não houver um snapshot no IndexedDB. A primeira gravação confirmada migra os dados para o IndexedDB e mantém a chave legada intacta. O IndexedDB registra qual conteúdo legado foi reconhecido. Uma nova gravação de uma aba antiga pode gerar uma divergência, inclusive se a chave for removida e depois recriada.

Quando o ProjectHub mostrar **Recuperação de dados** por divergência:

1. Use **Baixar cópia do IndexedDB** e **Baixar cópia do localStorage**. Guarde os dois arquivos separadamente. Se uma cópia contiver unidades UTF-16 isoladas, o arquivo bruto terá extensão `.utf16le` e precisará de reparo antes de ser importado como JSON UTF-8.
2. Confira qual cópia contém os dados que devem ficar ativos. Escolha **Usar cópia do IndexedDB** ou **Usar cópia do localStorage** e confirme. O aplicativo usa a cópia selecionada como um todo. Para preservar alterações de ambas, revise os dois arquivos separadamente e use **Restaurar um backup** com um JSON v1 reconciliado e válido.
3. Se os dados mudarem antes da confirmação, baixe novamente as cópias exibidas e revise a escolha. **Cancelar** mantém as duas origens e o bloqueio. Depois de resolver, atualize as abas antigas para evitar novas escritas na chave legada.

A interface bloqueia alterações comuns enquanto houver divergência. A escolha confirmada fica registrada no mesmo commit do IndexedDB. Uma nova alteração legada volta a acionar a recuperação.

Se a leitura falhar, o modo de recuperação bloqueia alterações comuns. Quando o navegador entrega o conteúdo original, ele pode ser baixado antes de tentar novamente ou confirmar a substituição por um backup válido. A cópia bruta usa UTF-8 quando o texto pode ser representado sem perdas, e UTF-16LE quando contém unidades substitutas isoladas. Se o navegador impedir o acesso ao armazenamento, restaure o acesso e tente a leitura novamente.

A importação só pede confirmação após validar a codificação UTF-8, o esquema JSON v1 e o tamanho final do snapshot. O limite é de 5.242.880 bytes. O backup preserva os até 500 registros do histórico, inclusive sua ordem. A última restauração fica em metadados locais e é exibida no histórico. A exportação inclui as atividades do snapshot. Campos desconhecidos são descartados. Textos são escapados na renderização e o servidor inclui Content Security Policy para scripts e estilos locais, além de limitar os caminhos publicados. O backup e o armazenamento local contêm dados em texto simples.

Consulte [QUALITY.md](QUALITY.md) para evidências das correções e [ROADMAP.md](ROADMAP.md) para os requisitos de integração com agentes.

## Testes

Execute a suíte de regras, persistência e renderização com o runner nativo do Node.js:

```sh
npm test
```

Os testes de navegador requerem Python com Playwright e Chromium. Com o servidor em execução:

```sh
python -B tests/browser_test.py -v
```

Se o Chromium estiver em outro caminho, informe `CHROMIUM_PATH`. Para validar outra instância, configure `PROJECTHUB_URL`. Os testes de migração carregam os arquivos antigos do commit `c0d9715c44f63050e09d6770e71df9930e44ceeb` em outra aba da mesma origem. Tenha esse commit disponível no clone Git usado pelos testes. A aplicação e a suíte do Node.js funcionam sem Playwright.

Os fluxos de navegador cobrem cadastro, alteração e exclusão em cascata, subtarefas, Kanban por arrastar e teclado, roadmap, busca, exportação, rejeição de arquivo inválido, restauração, tema persistente, layout móvel, recuperação do snapshot, concorrência entre abas, UTF-8 inválido e restauração no limite de bytes e de histórico.

### Integração contínua

O workflow [CI](.github/workflows/ci.yml) roda nos pushes para `main` e nas Pull Requests que têm `main` como destino. Uma nova revisão cancela a execução anterior da mesma PR. Após o workflow estar na branch padrão, use **Actions → CI → Run workflow** para dispará-lo manualmente.

Os dois jobs do CI executam em runners padrão `ubuntu-24.04`. **Node.js e integridade Git** verifica os objetos e o diff do Git e roda a suíte Node com cobertura. **Chromium e Playwright** testa a política de resultados das duas suítes, inicia o servidor local, aguarda a resposta HTTP e executa a suíte de navegador com a revisão de Chromium selecionada pelo Playwright. O servidor é encerrado ao sair, inclusive se um teste falhar. Ambos obtêm o histórico completo, necessário para verificar os objetos e carregar a versão legada usada nos testes de migração.

Na PR, abra **Checks** ou, no repositório, **Actions → CI** para consultar o resultado, a revisão testada, os logs de cada etapa e a cobertura Node. Uma revisão está apta à revisão humana quando **os dois jobs estiverem verdes**. Falha de teste, preparação, inicialização ou integridade deixa o job correspondente vermelho. Em falhas de navegador, abra a etapa **Iniciar servidor e executar testes no Chromium** para ver a saída da suíte e o log do servidor. A cobertura Node mede os módulos executados nessa suíte. O CI não mede cobertura de navegador.

Os checks exigem pelo menos **21 testes Node** e **19 testes Chromium efetivamente aprovados**. Depois do código de saída da suíte, o CI verifica as contagens estruturadas do runner Node e do `unittest`, incluindo a indicação de conclusão e a consistência do plano e dos resultados. No Node, os eventos individuais de casos e suítes também precisam coincidir com o resumo. Só casos aprovados contam para o mínimo. Arquivos sem casos não contam, e uma suíte agrupada ignorada, cancelada ou marcada como `todo` bloqueia o CI. Suíte vazia, cancelamento, caso ignorado ou `todo`, resultado ausente ou inválido e execução incompleta falham. Os testes da política usam fixtures isoladas e ficam fora das contagens das duas suítes do produto.

Para alterar os mínimos, apresente na PR o inventário anterior e o novo de cada suíte, o motivo da alteração e a evidência de que os objetivos continuam cobertos. Atualize as constantes em [scripts/ci/check-results.mjs](scripts/ci/check-results.mjs) e os testes da política na mesma PR, com revisão explícita do novo mínimo. Atualize o piso ao acrescentar casos que devam se tornar obrigatórios. Trate uma redução como mudança de política sujeita à revisão, inclusive se houve substituição de casos por outros mais abrangentes.

Para reproduzir a execução de testes em Linux com Node.js 24.22.3 e Python 3.12.14, use um ambiente virtual Python e execute a partir da raiz:

```sh
git fsck --full
git diff --check origin/main HEAD
node --test scripts/ci/verify-policy.mjs
bash tests/run-node.sh
python -m pip install --no-cache-dir --only-binary=:all: -r tests/requirements-ci.txt
python -m playwright install --with-deps --no-shell chromium
export CHROMIUM_PATH="$(python -c 'from playwright.sync_api import sync_playwright; playwright = sync_playwright().start(); print(playwright.chromium.executable_path); playwright.stop()')"
bash tests/run-browser.sh
```

O script usa a porta 3000 em loopback por padrão. Configure `PORT` para uma porta livre se necessário. Em um Linux com os pacotes do navegador já instalados, o download do navegador pode ser feito sem `--with-deps`. O CI instala as dependências de sistema a partir da imagem do GitHub e dos repositórios Ubuntu. A imagem e esses pacotes podem mudar, mesmo com Node, Python, Playwright e as Actions fixados.

**Consumo estimado:** cerca de **3 a 6 minutos de runner somados por revisão**, incluindo preparação e instalação, com limites de 5 e 12 minutos para os jobs. A duração real depende dos downloads e da fila. Runners hospedados padrão são gratuitos para este repositório público. O workflow não publica artefatos, não usa cache persistente e não faz deploy. Se a visibilidade do repositório ou o tipo de runner mudar, confira a franquia antes de executar. [Cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

**Proteção de `main` após a verificação independente (NC-011).** Um administrador deve confirmar a disponibilidade dos controles para a visibilidade e o plano vigentes e então aplicar este procedimento:

1. Em **Settings → Branches**, crie ou edite uma regra de proteção para o padrão exato `main`.
2. Exija uma Pull Request antes de integrar, com aprovação humana, e habilite **Require status checks to pass before merging**.
3. Escolha os checks **Node.js e integridade Git** e **Chromium e Playwright**, conforme aparecem na execução verificada. Selecione GitHub Actions como origem dos checks quando essa opção estiver disponível.
4. Confira com uma PR de teste que a integração fica bloqueada enquanto um dos checks estiver pendente ou falhar. Se o plano não oferecer a proteção, mantenha a verificação e a aprovação humana como procedimento manual.

A proteção de branches está disponível para repositórios públicos no GitHub Free. A regra depende de decisão e configuração humanas. [Branches protegidas](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
