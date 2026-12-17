# Roadmap do ProjectHub

## Pré-requisitos obrigatórios para agentes

A integração de agentes fica condicionada à implementação e à validação dos oito controles abaixo antes de qualquer permissão de escrita. O histórico local da versão 1.0 e os eventos de um backup têm finalidade informativa.

| Controle | Requisito de aceite |
| --- | --- |
| Autoria verificável | A camada confiável autentica o agente ou operador, atribui a identidade a cada comando e registra origem, horário e recurso afetado. Identidades declaradas pelo cliente ou por um backup não conferem autoria. |
| Comandos tipados | Uma interface versionada aceita apenas comandos enumerados, com esquema de entrada, identificação estruturada dos recursos e validações de negócio. Entradas inválidas são recusadas sem alterar o estado. |
| Controle de revisão | Todo comando de escrita informa a revisão esperada do recurso. Comparação e aplicação ocorrem na mesma transação. Comandos com revisão obsoleta retornam conflito, com recarga do estado antes de nova decisão. |
| Idempotência | Cada execução recebe uma chave vinculada ao agente, ao comando e ao conteúdo. Repetir a mesma solicitação devolve o resultado anterior. Reutilizar a chave com conteúdo diferente é um conflito. |
| Permissões por agente | A camada confiável verifica escopo por agente, recurso e operação. Acesso é negado por padrão, com permissões mínimas revogáveis e reavaliadas a cada comando. |
| Registro independente de auditoria | Um registro protegido e separado do histórico da interface conserva identidade, operação, recurso, revisões, chave de idempotência, autorização e desfecho. O executor não pode alterar nem excluir as próprias entradas. A restauração de um backup não substitui esse registro. |
| Textos importados como dados não confiáveis | Títulos, descrições e históricos importados permanecem dados sem autoridade. Esses campos são delimitados ao serem apresentados a um agente. Comandos só podem ser construídos pela interface tipada e ainda passam pelos controles de autorização e revisão. |
| Aprovação humana para ações destrutivas | Exclusões, limpezas e restaurações que substituem dados exigem aprovação explícita de uma pessoa autorizada. A aprovação é de uso único, expira e se vincula ao comando, aos recursos, ao impacto apresentado e à revisão. Mudança de escopo ou de revisão exige nova aprovação. |

A aceitação exige testes que demonstrem bloqueio de identidade falsificada, comandos inválidos, revisão obsoleta, repetição indevida, ações sem permissão e aprovação ausente ou expirada. Os testes também devem demonstrar integridade do registro independente e ausência de efeitos quando texto importado é interpretado como instrução.

## ProjectHub 1.1A

O [workflow CI](.github/workflows/ci.yml) executa os testes Node.js com cobertura, a verificação Git e a suíte Chromium em PRs para `main`, pushes em `main` e, após estar na branch padrão, por acionamento manual. Os dois jobs precisam passar antes da aprovação humana. Consulte no README o [procedimento de diagnóstico e os limites do CI](README.md#integração-contínua).

A [NC-009](https://github.com/guifsantos41-prog/codex-lab/issues/2) segue aberta para tratamento posterior. Os requisitos da NC-006 continuam obrigatórios antes de qualquer escrita por agentes.

### Endurecimento do CI

- **NC-010.** Validar resultados estruturados e exigir pelo menos 21 casos Node e 19 Chromium aprovados. Os eventos individuais do Node devem confirmar o resumo, excluir arquivos sem casos do mínimo e rejeitar agrupamentos ignorados, cancelados ou marcados como `todo`. As regressões também cobrem agrupamentos legítimos. Alterações dos mínimos exigem revisão explícita do inventário de testes.
- **NC-011.** Acompanhar a governança e a aplicação de proteção de `main` na [Issue #4](https://github.com/guifsantos41-prog/codex-lab/issues/4).
- **NC-012.** A chave de concorrência permanece por evento e ref nos pushes, e por PR para cancelamento de revisões obsoletas. Uma chave por SHA preservaria os pushes intermediários, mas permitiria executar todos os commits de uma rajada em paralelo, consumindo mais minutos e runners. A fila atual preserva a execução ativa e pode substituir um push pendente pelo mais recente. Se for necessário ter evidência de CI para cada SHA de `main`, reavalie com dados de frequência e consumo antes de mudar a política. [Concorrência do GitHub Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)

## ProjectHub 1.1B

O [manual de governança](docs/governance.md) define a divisão entre desenvolvimento, qualidade e fundador, as evidências de liberação e o tratamento de incidentes e reversões. Esta etapa entrega o procedimento e o plano administrativo. A NC-011 fica aberta até que o fundador autorize a configuração e haja evidência de bloqueio efetivo em `main`. A NC-012 segue como risco residual da fila de pushes.
