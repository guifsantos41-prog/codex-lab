# Governança de desenvolvimento do ProjectHub

A [Issue #4](https://github.com/guifsantos41-prog/codex-lab/issues/4) acompanha a governança e a proteção de `main` da NC-011. O [AGENTS.md](../AGENTS.md) define os limites de atuação dos agentes. A NC-009 segue no backlog da [Issue #2](https://github.com/guifsantos41-prog/codex-lab/issues/2), e os oito controles da [NC-006](../ROADMAP.md#pré-requisitos-obrigatórios-para-agentes) são impeditivos para futuras permissões de escrita por agentes no produto.

## Fluxo de mudança e liberação

1. **Escopo.** O fundador autoriza a entrega em uma issue ou registro explícito. O desenvolvimento confirma o SHA de base, cria a branch autorizada, implementa a mudança e registra testes, riscos, NCs e reversão em uma PR destinada a `main`. Mudanças de escopo retornam ao fundador.
2. **CI.** O desenvolvimento registra a execução que corresponde à PR. Os dois checks são **Node.js e integridade Git** e **Chromium e Playwright**. Verifique ambos com conclusão `success` e confira nos logs os resultados aplicáveis. O inventário vigente é de 21 testes Node, 19 Chromium e 10 da política de CI.
3. **Auditoria independente.** Uma sessão que ficou fora da implementação verifica o SHA em checkout separado. Confere integridade, diff, critérios de aceite, logs e riscos. Pode executar testes adicionais sem editar a entrega. Registra na PR o SHA, evidências, limitações, achados por criticidade e parecer. Se houver correções, o desenvolvimento volta a atuar na branch e a qualidade verifica a nova revisão. Um parecer negativo ou achado impeditivo requer tratamento e nova verificação antes da liberação.
4. **Decisão do fundador.** O fundador confere o parecer, os checks, o escopo e os riscos residuais. Em sessão autenticada sob seu controle, registra na PR a sua decisão e o SHA completo do head, o SHA da base conferida e os links do parecer e da execução. Registra também as ressalvas aceitas e o escopo de liberação.
5. **Integração.** Somente o fundador executa o merge. Antes da ação, compara o head da PR e a base com o registro e confirma o CI e o parecer aplicáveis. Uma mudança do head invalida a auditoria e a autorização para a versão anterior. Uma mudança da base exige nova verificação da integração e novo registro de autorização. Quando usar a CLI em sessão própria, o fundador pode acrescentar `--match-head-commit <SHA autorizado>` ao comando de merge para que o servidor recuse uma mudança do head. Registra na PR o SHA integrado e confere o run de `main`.

Formato sugerido para o registro humano na conversa da PR:

```text
Decisão do fundador = autorizo a integração | devolvo para correção
PR e escopo =
SHA completo autorizado =
SHA de main conferido =
Parecer independente =
Execução do CI =
Riscos aceitos e justificativa =
```

O fundador publica esse registro diretamente. Uma permissão de push em branch de trabalho, a conclusão do CI e um parecer técnico têm escopos próprios. Se o fundador estiver indisponível, a liberação aguarda sua decisão.

## Fundador único e proteção proposta

A proposta combina bloqueios nativos para o fluxo Git e um controle humano registrado para a autorização de liberação. O GitHub impede que o autor aprove formalmente a própria PR. Exigir uma aprovação nativa de terceiro inviabilizaria as PRs de autoria do fundador enquanto ele for o único humano. Use **PR obrigatória com zero aprovações nativas exigidas**, os checks obrigatórios abaixo e a autorização registrada pelo fundador para o SHA auditado. A auditoria continua em sessão separada, com evidência própria e sem permissão para integrar.

| Controle para `main` | Configuração proposta após autorização específica |
| --- | --- |
| PR obrigatória | Regra para a branch exata `main`, com PR para integrar. No modelo de fundador único, mantenha o número mínimo de aprovações nativas em zero e deixe desativadas as exigências de revisão por CODEOWNERS e de aprovação por pessoa diferente da última a enviar mudanças. |
| Checks obrigatórios | Exija **Node.js e integridade Git** e **Chromium e Playwright**. Selecione GitHub Actions como origem esperada quando a opção estiver disponível e exija que a branch esteja atualizada com a base. No ato da integração, o fundador confere `success` nos dois jobs do run aplicável. |
| Integridade das referências | Bloqueie atualizações não fast-forward e exclusão. Em proteção clássica, mantenha desabilitados **Allow force pushes** e **Allow deletions**. Aplique a regra a administradores com **Do not allow bypassing the above settings**, quando disponível. Em rulesets, use enforcement ativo e mantenha a lista de bypass vazia. |
| Liberação humana | Registre a decisão para o head e a base conferidos. Restrinja a atuação dos agentes a desenvolvimento e auditoria. Mantenha as credenciais administrativas e a ação de merge sob controle do fundador. |

O controle humano por comentário é **procedimental**. O GitHub pode habilitar o botão de merge depois dos checks mesmo com a autorização pendente, e quem possui acesso de escrita pode ter capacidade técnica de integrar. Até obter um controle técnico específico, a aplicação da política depende da custódia das credenciais e do procedimento humano. O acesso observado pela integração tem alcance administrativo no repositório. Quando a plataforma e a operação permitirem, separe acesso de leitura para auditoria e acesso mínimo para desenvolvimento, mantendo a administração com o fundador.

Se for exigido que a plataforma bloqueie a ausência de autorização, há duas alternativas para decisão posterior:

- Um **check obrigatório emitido por uma integração confiável**, controlada pelo fundador e externa ao código modificável da PR. Deve verificar identidade humana, PR, head e base, vincular o parecer e a execução correspondente e invalidar a autorização obsoleta ou revogada. Avalie permissões, plano, implantação, operação e auditoria da integração antes de autorizar. As credenciais do check ficam fora dos jobs da PR.
- Uma **aprovação nativa por uma segunda pessoa real**, se houver revisor humano disponível no futuro. Exige administração de acesso e um revisor elegível, preservando a independência do parecer técnico.

Quando os recursos do plano forem insuficientes, use o procedimento manual e registre que a plataforma ainda permite a integração sem esses bloqueios. A NC-011 fica aberta até haver evidência efetiva. Consulte a [disponibilidade de branches protegidas](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) e as [regras de revisão de PR](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews).

## Aplicação e teste administrativo da NC-011

A execução deste plano deve ser uma tarefa separada, com autorização específica do fundador para as regras, os alvos de teste e a reversão. O [registro de qualidade](../QUALITY.md#projecthub-11b--governança-e-nc-011) contém o inventário observado na entrega.

1. **Registrar o estado anterior.** O fundador anota o SHA de `main`, o plano e a visibilidade, e guarda uma cópia das regras atuais e de seu escopo, dos checks e das opções de bypass. Confere os dois nomes na execução mais recente. Se os detalhes só estiverem disponíveis na interface administrativa, usa uma sessão própria e guarda evidências sem dados sensíveis.
2. **Ensaiar a política em alvo descartável.** Cria uma branch descartável a partir do SHA registrado e usa uma regra ou ruleset temporário com os mesmos controles de referência. Com as permissões que serão afetadas, tenta push direto, force-push e exclusão apenas nessa branch, usando commits sintéticos. Registra as recusas do servidor e compara as referências antes e depois. Se a regra estiver incorreta, a tentativa pode mudar a branch de teste. A equivalência entre a regra de ensaio e a regra final precisa ser registrada.
3. **Aplicar a regra de `main`.** Após verificar o ensaio, o fundador usa **Settings → Branches** para a proteção clássica ou **Settings → Rules → Rulesets** para um ruleset ativo. Seleciona o escopo exato de `main`, configura os controles da tabela, evita regras concorrentes e registra a configuração efetiva.
4. **Validar os checks em uma PR descartável para `main`.** Abre uma PR de teste com alterações sintéticas. Registra o bloqueio observado com um check pendente e com um check que falha de forma controlada, mantendo o outro check verde quando viável. Corrige a fixture para observar os dois checks com `success` e comprovar que a barreira técnica permite a integração. Fecha a PR sem merge e registra o SHA de `main` antes e depois. A tentativa de push direto permanece restrita à branch de ensaio. A evidência de `main` combina a configuração efetiva, o bloqueio observado na PR descartável e a equivalência da regra testada.
5. **Registrar a evidência na Issue #4.** Inclui configurações aplicadas, identidade e papel do operador, SHAs, mensagens de recusa, links dos checks, conclusão e limites do teste. Para encerrar a NC-011, exige evidências de bloqueio efetivo da regra de PR, dos checks e das operações de referência. Registra separadamente se a autorização por SHA é procedimental ou se um bloqueio técnico também foi instalado e validado.

**Reversão da configuração.** Se houver bloqueio indevido, o fundador registra o incidente, suspende liberações e, mediante autorização de reversão, restaura a configuração capturada ou retira apenas a regra criada na mudança. Reconsulta as regras efetivas e o SHA de `main`, registra o intervalo e os controles restaurados e remove os alvos descartáveis autorizados. Reaplica a proteção em nova janela com diagnóstico registrado.

## Incidentes e reversão de código ou dados

1. Registre o incidente com momento, versão, escopo, impacto, sintomas, evidências e responsável. Suspenda novas integrações até determinar a extensão. Preserve logs redigidos e backups fora de PRs públicas. Se uma credencial estiver envolvida, o fundador coordena a contenção, revogação ou rotação.
2. Identifique a última versão íntegra e o commit a desfazer. Para código já integrado, prepare um revert em nova branch com PR, testes e auditoria, preservando o histórico. Para um merge commit, confirme o pai principal antes do revert. Use uma PR nova para reaplicar uma correção depois.
3. Avalie efeitos sobre dados separadamente. Antes de migração ou restauração, documente cópias disponíveis, valide a restauração em ambiente isolado e peça decisão específica do fundador sobre a origem, o destino e os registros afetados. O [procedimento de recuperação](../README.md#dados-e-segurança) descreve a exportação das duas cópias em caso de divergência.
4. Registre a decisão de reversão com SHA, evidência e resultado. O fundador integra a PR de revert pelo fluxo de autorização. Após a reversão, confirme os checks, o estado da versão, a integridade dos dados e as ações pendentes.
