# ProjectHub 1.0 — Tratamento das não conformidades

O commit auditado foi `c0d9715c44f63050e09d6770e71df9930e44ceeb`. Os identificadores seguem a solicitação de correção. A NC-006 corresponde ao achado 7 do relatório e a NC-007 corresponde ao achado 6. [Relatório independente na PR #1](https://github.com/guifsantos41-prog/codex-lab/pull/1#issuecomment-7469123631)

## Reprodução e causa raiz

| ID | Criticidade | Reprodução no commit auditado, causa e impacto |
| --- | --- | --- |
| NC-001 | Alta | Um snapshot com versão 99 acionou o aviso de leitura. A troca de tema sobrescreveu o original com o estado de demonstração. A leitura salvava o conteúdo ilegível como referência de gravação antes de validar e a interface mantinha os comandos de escrita disponíveis. O mesmo caminho de persistência afetava as demais gravações comuns. |
| NC-002 | Alta | Um JSON de 5.242.675 bytes foi importado e exportado com sucesso. Após a limpeza, o arquivo gerado chegou à confirmação de restauração e foi recusado como grande demais. O mesmo erro ocorreu ao confirmar um arquivo de exatamente 5.242.880 bytes. O evento de importação era acrescentado depois da pré-validação e alterava o tamanho gravado. |
| NC-003 | Média | Restaurar 500 atividades substituiu o último evento original por um evento de importação. A reutilização do histórico limitado para registrar a restauração truncava o conteúdo do backup. |
| NC-004 | Média | Um teste determinístico inseriu a operação do segundo escritor após a comparação do primeiro e antes do seu `setItem()`. Os dois foram aceitos e a última escrita apagou a outra. A comparação e a gravação em `localStorage` ocorriam separadamente, com impacto em todas as operações de escrita. |
| NC-005 | Média | A 320 px, abrir o menu e trocar o tema pelo teclado manteve a navegação visível. O botão reconstruído indicou `aria-expanded="false"` e “Abrir menu”. A classe visual persistia enquanto o botão voltava aos valores iniciais. |
| NC-006 | Média, condicionada à futura integração | A inspeção do esquema e dos fluxos mostrou que data, tipo e descrição de uma atividade podem vir do backup. O histórico local não verifica autor, origem ou aprovação e pode ser substituído. Esse histórico não sustenta autorização ou auditoria de agentes. |
| NC-007 | Baixa | Um byte inválido no título de um JSON permitiu abrir a confirmação. `File.text()` converteu o byte em U+FFFD antes da validação do esquema, que aceitou o texto modificado. |

## Correções, evidências e riscos residuais

| ID | Ação corretiva | Evidência e teste associado | Status de verificação | Risco residual |
| --- | --- | --- | --- | --- |
| NC-001 | O modo de recuperação bloqueia gravações comuns na interface e na camada de persistência. Permite baixar uma cópia do original capturado, tentar a leitura novamente ou confirmar explicitamente uma restauração validada. O original legado só pode ser removido depois do commit do substituto. | `test_unreadable_snapshot_keeps_original_and_requires_replacement` compara o original antes e após ação ordinária e cancelamento. `test_existing_indexeddb_snapshot_is_recoverable_without_reencoding` compara as unidades UTF-16 de uma cópia de recuperação. O teste Node de estado legado ilegível também força falha ao confirmar a substituição e confirma a preservação do original. | Verificada internamente. | Se o navegador recusar acesso ao armazenamento, a interface só pode oferecer nova tentativa. A limpeza da chave legada é feita após a transação e pode falhar separadamente. |
| NC-002 | Valida a entrada em bytes e serializa o snapshot final antes de exibir a confirmação. A revisão e a data da última restauração ocupam metadados locais de tamanho fixo e ficam fora do backup. | `test_previously_exported_near_limit_backup_can_be_restored` reproduziu a recusa no commit auditado e agora compara a exportação antes e depois da restauração. `test_exported_backup_round_trips_at_the_byte_limit` testa 5.242.880 bytes com caracteres multibyte e recusa 5.242.881 bytes antes da confirmação. | Verificada internamente. | A cota física e o espaço temporário que o IndexedDB precisa para concluir a transação dependem do navegador. Quota ou permissões podem mudar entre a validação e a gravação. Nesses casos a transação falha sem aplicar a substituição. |
| NC-003 | Preserva os eventos importados e registra a última restauração em metadados locais da mesma transação. O evento aparece no histórico da interface fora da lista de atividades do backup. | `test_import_preserves_every_history_entry_and_logs_restoration` compara os 500 registros após recarga e confere tanto o último original como o registro local. O teste Node compara ordem e texto integral, inclusive espaços. | Verificada internamente. | A operação de restauração registra a mais recente neste navegador. A política de retenção de 500 atividades continua a valer para novas atividades ordinárias. |
| NC-004 | Uma transação `readwrite` do IndexedDB verifica a revisão e atualiza o snapshot de forma atômica. Cada gravação gera revisão nova. | `test_concurrent_tab_writes_commit_only_one_revision` enfileira dois escritores reais de abas diferentes com a mesma revisão enquanto uma transação mantém o armazenamento ocupado. Verifica um commit, um conflito e os dados do vencedor após recarga. Os testes Node preservam as verificações de revisão obsoleta, gravação idêntica e falha de persistência. | Verificada internamente. | A serialização cobre os escritores desta versão e da mesma origem. Abas que ainda executam o código anterior devem ser recarregadas na atualização. O navegador pode indisponibilizar o banco ou o canal de notificações. |
| NC-005 | O mesmo estado controla a classe visual, o nome acessível e `aria-expanded` em toda renderização. | `test_mobile_menu_accessible_state_survives_keyboard_theme_change` abre com Enter, troca o tema com Espaço, fecha com Escape, verifica retorno de foco, reabre e navega pelo teclado. | Verificada internamente. | A validação usa teclado e árvore de acessibilidade do Chromium. Leitores de tela e outros motores ficaram fora desta execução. |
| NC-006 | Os oito controles obrigatórios e seus critérios de aceite estão formalizados no [ROADMAP.md](ROADMAP.md). | Revisão dos requisitos do roadmap e teste Node que confirma que atributos de autoria, origem, revisão e aprovação vindos do backup não passam pelo esquema de atividades. | Requisitos documentados. Validação da integração reservada à implementação futura. | O histórico local segue informativo. Autenticação de agentes, autorização e auditoria confiável dependem dos controles futuros. |
| NC-007 | A importação lê bytes e usa decodificador UTF-8 no modo fatal antes de interpretar o JSON ou pedir confirmação. | `test_invalid_utf8_is_rejected_without_touching_saved_state` verifica aviso, ausência de confirmação e igualdade da exportação após recarga. O teste Node rejeita bytes e sequência truncada e aceita U+FFFD quando foi codificado corretamente. | Verificada internamente. | Arquivos de outras codificações precisam ser convertidos para UTF-8 antes da importação. |

## Validação da engenharia

- `npm test` e `node --test --experimental-test-coverage` passaram em 20 testes com Node.js 24.22.3. Cobertura dos módulos medidos pelo Node de 71,81% de linhas, 87,34% de ramos e 76,72% de funções. Essa medição não inclui a execução da interface, do IndexedDB nativo ou do servidor pelos testes de navegador.
- `python -B tests/browser_test.py -v` passou em 14 testes com Python 3.12.14, Playwright 1.62.0 e Chromium 156.0.8078.79. A suíte inclui integração com IndexedDB, duas abas, regressões da interface e verificação HTTP dos cabeçalhos de segurança, métodos e acesso a arquivos internos.
- Foram preservados os 14 objetivos originais no Node e os 5 fluxos originais no navegador. Os testes de armazenamento foram adaptados à API assíncrona. O teste de edição aguarda a confirmação da interface antes de recarregar e continua verificando a persistência. A verificação da importação passou a conferir o histórico integral e o registro separado.
- `git diff --check` e `git fsck --full` passaram. A revisão de mudanças manteve o formato de backup v1, o escape do conteúdo importado e a política de segurança do servidor.

## NC-008 — Divergência entre versões durante a migração

**Criticidade alta.** A [auditoria final](https://github.com/guifsantos41-prog/codex-lab/pull/1#issuecomment-7661987320) confirmou que uma aba antiga podia informar “Projeto salvo” para uma gravação que ficava ausente da interface e do backup novos. A engenharia reproduziu o cenário com `c0d9715` e `a20e78a` em abas reais do mesmo perfil e da mesma origem. Com a transação nativa retida entre o sucesso do `put` e `oncomplete`, a aba antiga gravou em `localStorage`. O commit do IndexedDB manteve o snapshot anterior, e os dois backups divergiram sem aviso após recarga e reabertura.

**Causa e solução.** IndexedDB e localStorage não compartilham a transação. O código anterior comparava e depois tentava remover a chave legada, e dava precedência absoluta ao IndexedDB depois da migração. O adaptador agora conserva a chave legada e registra o conteúdo reconhecido junto da revisão e do snapshot IndexedDB. Compara novamente a chave no callback transacional antes do `put`. Depois do commit, na inicialização, em eventos de armazenamento e ao restaurar a página do cache de navegação, relê as duas origens. Uma cópia legada diferente da reconhecida e do snapshot aciona recuperação. Uma instalação já migrada que não tem referência reconhecida também entra em recuperação quando as duas cópias divergem.

O modo seguro bloqueia alterações, oferece exportações separadas e exige confirmação para adotar uma cópia ou restaurar um backup revisado. A confirmação verifica a revisão IndexedDB e o conteúdo legado exibido. Cancelar preserva ambos. A migração e a recuperação não removem a chave legada, eliminando a tentativa de limpeza entre uma comparação e uma eventual escrita de outra aba. O formato do backup v1 permanece igual.

**Evidências da engenharia.**

- `test_migration_rejects_legacy_write_before_comparison` enfileira a transação atual, grava pela interface antiga antes da comparação e verifica conflito, ausência de migração parcial e migração bem-sucedida na nova tentativa.
- `test_migration_detects_legacy_write_between_put_and_commit` mantém o `put` nativo pendente de commit durante uma escrita pela interface antiga. Compara as duas exportações byte a byte, cancela a recuperação, verifica ambas as origens após recarga e confirma a escolha do legado.
- `test_migration_detects_later_legacy_edits_deletions_and_recreated_key` testa alterações independentes, edição de tarefa, exclusão em cascata, vínculo e histórico. Reabre em outra aba e compara as duas cópias, confirma a escolha do IndexedDB e verifica nova divergência após remoção e recriação externa da chave.
- `test_migration_native_abort_and_retry_when_legacy_cleanup_is_denied` aborta após sucesso do `put` nativo e confirma que o legado fica intacto e o IndexedDB sem snapshot. A nova tentativa funciona com uma política que recusaria remoção da chave e verifica que a aplicação nunca pede essa remoção.
- `test_recovery_for_previous_migration_without_legacy_fingerprint` recupera uma migração feita pelo formato anterior e confirma a restauração de um arquivo revisado que contém alterações de ambas as cópias.
- A suíte preserva o teste com duas transações reais da versão atual e um único vencedor. O teste Node de recuperação também rejeita uma confirmação se o legado mudar desde a apresentação das cópias.

**Resultado das suítes.** `npm test` passou em 21 testes e `python -B tests/browser_test.py -v` passou em 19 testes no Chromium, preservando os objetivos dos 34 testes anteriores. Os testes Node que verificavam a remoção da chave agora verificam sua preservação após a migração ou substituição explícita. A cobertura Node foi de 71,79% de linhas nos módulos medidos, sem incluir a cobertura de navegador.

**Limitações e riscos residuais.** A aplicação antiga ainda pode gravar enquanto estiver aberta. Cada mudança não reconhecida reapresenta o modo seguro. A aplicação não controla exclusão, sobrescrita ou expiração feita fora da versão atual e não arquiva todas as versões sucessivas produzidas por um cliente antigo. Até a confirmação, preserva o snapshot IndexedDB e a chave legada disponível. O usuário deve guardar os dois arquivos antes de escolher ou reconciliar manualmente. O reconhecimento usa SHA-256 onde Web Crypto está disponível e armazena o conteúdo exato como referência quando a API de digest está indisponível. A cota e a retenção dependem do navegador. A validação usa Chromium e aborto antes do commit, sem simular queda de energia após a confirmação.

A verificação independente de eficácia da correção da NC-008 permanece pendente.

## ProjectHub 1.1A — Endurecimento da integração contínua

### NC-010 — Execução efetiva das suítes

A [auditoria da PR #3](https://github.com/guifsantos41-prog/codex-lab/pull/3#issuecomment-7662704769) mostrou que um runner pode sair com código zero sem aprovar nenhum teste. Nos dois jobs, o código de saída da suíte continua sendo respeitado. Se a suíte retorna sucesso, o CI ainda exige aprovação da validação de resultados.

O reporter Node coleta o plano e o resumo globais, além dos eventos finais de aprovação ou falha. O validador confronta os totais dos eventos com o resumo, distingue casos reais dos resultados sintéticos de arquivos e inspeciona as diretivas de cada suíte agrupada. O runner Python compara o número de casos carregados com os casos executados e registra sucessos usando `unittest.TestResult`. Cada comando cria um relatório temporário para aquela execução e o remove ao terminar. O validador exige **21 aprovações Node** e **19 aprovações Chromium**, além de identificação correta da suíte, contagens consistentes e ausência de falhas, cancelamentos, interrupções, casos ignorados e `todo`. Falhas esperadas ou sucessos inesperados do `unittest` também bloqueiam a aprovação. A cobertura permanece nos logs do Node.

| Cenário | Evidência automatizada e resultado esperado |
| --- | --- |
| Suíte vazia | Comandos completos em fixtures isoladas. O Node passa pelo runner e recebe código 1 da política. O Chromium conserva o código nativo do `unittest` quando ele recusa zero testes. |
| Todos ignorados ou parte ignorada | Os comandos completos rejeitam tanto todos os casos ignorados como uma suíte com o mínimo de aprovações mais um caso ignorado. Um `todo` adicional no Node também bloqueia. |
| Resultado incompleto e mínimo insuficiente | A validação recusa planos ou totais divergentes, inclusive quando o contador de aprovados alcança o mínimo. Os comandos retêm a falha com apenas 20 testes Node ou 18 Chromium aprovados. |
| Falha real de teste | Testes sintéticos falham sob os dois runners. Os comandos conservam o código 1 do runner e o diagnóstico original. |
| Resultado ausente ou malformado | A interface de linha de comando recusa arquivo inexistente, vazio, JSON quebrado, estrutura incompleta, identificação errada ou contagens inválidas. |
| Falha de inicialização | Uma porta ocupada que já responde por HTTP produz erro `EADDRINUSE`. O comando termina antes de chamar a suíte. |
| Aprovação legítima | Fixtures aprovadas no piso e execução das duas suítes reais. Os dez testes de política são executados separadamente e ficam fora das contagens do produto. |

As verificações de política não alteram os casos do aplicativo. Node usa o inventário descoberto pelo runner completo e Chromium carrega a suíte sem filtro. As contagens são um piso revisado para cada suíte. Elas não provam, por identidade, que um caso removido foi reposto por outro que cobre o mesmo objetivo. A revisão do inventário continua exigida para alterações dos mínimos. A verificação independente desta entrega está pendente.

#### Correção residual verificada pela engenharia

O [relatório independente](https://github.com/guifsantos41-prog/codex-lab/pull/3#issuecomment-7802827761) identificou dois falsos verdes. Reproduzi ambos no Node 24.22.3. No commit anterior, 21 arquivos sem declarações de teste atingiam o mínimo. Uma suíte agrupada ignorada ao lado de 21 casos reais também passava, com `skipped: 0` no resumo.

O comando agora fixa o isolamento por processo. Nesse modo, os eventos de casos e suítes informam o arquivo de entrada. Um resultado sintético de arquivo só é reconhecido quando nome e caminho coincidem, na raiz e na posição inicial, sem arquivo de entrada próprio. Esses resultados explicam a diferença no resumo e ficam fora do mínimo de aprovações. Os eventos individuais de falha, `skip` ou `todo` bloqueiam o resultado, inclusive para agrupamentos. O código nativo de uma suíte cancelada continua sendo propagado.

As regressões cobrem 21 arquivos vazios, 20 casos reais acompanhados de arquivos vazios, um caso real com o nome do próprio arquivo, agrupamentos aninhados legítimos, grupos ignorados, cancelados e `todo`, e eventos ausentes, inválidos ou divergentes. Os sete testes anteriores da política e as duas suítes de produto continuam executados. Uma atualização do Node precisa manter as regressões verdes, pois a identificação dos eventos é verificada contra o runner fixado no workflow.

### NC-011 e NC-012

A NC-011 passou para a [Issue #4](https://github.com/guifsantos41-prog/codex-lab/issues/4). A proposta e a verificação do estado atual estão registradas na seção 1.1B.

Na NC-012, a chave por commit foi avaliada e adiada. Separar cada SHA permitiria mais execuções de pushes em rajada. A coalescência de pushes pendentes e o cancelamento de revisões obsoletas de PR foram mantidos conforme o [roadmap](ROADMAP.md#endurecimento-do-ci).

A [NC-009](https://github.com/guifsantos41-prog/codex-lab/issues/2) permanece fora do escopo. Os oito requisitos da NC-006 continuam obrigatórios antes de conceder escrita a agentes.

## ProjectHub 1.1B — Governança e NC-011

Base conferida em `main` no SHA `b8313bb255127ea8ed345c671615313f34591544`. A consulta ao GitHub foi feita apenas para inventário. Os resultados registram a configuração observável durante a entrega.

| Verificação | Evidência |
| --- | --- |
| Visibilidade e titularidade | O repositório está público, pertence a uma conta pessoal e tem `main` como branch padrão. A listagem de colaboradores diretos retornou apenas o titular, com papel `admin`. Os metadados retornaram capacidade administrativa para a sessão da integração. |
| Proteção | A consulta a `branches/main` retornou `protected: false`. As consultas a `rules/branches/main` e `rulesets?includes_parents=true` retornaram listas vazias. |
| Limites da consulta | Os endpoints detalhados de proteção clássica, permissões de Actions e padrões de workflow retornaram `HTTP 403 — Resource not accessible by integration`. A API de conta não informou o plano efetivo. O fundador deve confirmar a disponibilidade na interface antes de aplicar. |
| Checks observados | Os checks **Node.js e integridade Git** e **Chromium e Playwright** constam como `success`, emitidos por `github-actions` no [run de main](https://github.com/guifsantos41-prog/codex-lab/actions/runs/50034572041) do SHA de base. O YAML usa `contents: read`. |

**Validação local.** Passaram os 21 testes Node, 19 Chromium e dez testes da política de CI. O Chromium local foi o do sistema com Playwright 1.62.0. Os arquivos das suítes e o workflow preservam o conteúdo da base. Os checks da PR de entrega devem ser registrados na conversa da PR com os links para os logs e o SHA.

**Estado da NC-011.** Aberta. O [plano administrativo](docs/governance.md#aplicação-e-teste-administrativo-da-nc-011) separa o ensaio em branch descartável da prova dos checks na PR descartável para `main`, com procedimento de reversão da configuração. O parecer técnico, o registro humano ligado ao SHA e a integração são atos distintos. A configuração e o teste de bloqueio efetivo dependem de autorização específica do fundador.

Os oito controles da NC-006 continuam no [roadmap](ROADMAP.md#pré-requisitos-obrigatórios-para-agentes). A NC-009 segue na [Issue #2](https://github.com/guifsantos41-prog/codex-lab/issues/2), e a NC-012 permanece como risco residual.
