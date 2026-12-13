# Changelog

Todas as mudanças relevantes deste projeto. Formato baseado em
[Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [1.27.0] - 2026-12-13

### Adicionado

- **Ligações da OS (fatia E4)**: opção "Agendar instalação" no wizard de cliente novo com link para a OS criada; "Gerar OS de retirada" nos recolhimentos; comodato entregue e "Equipamento devolvido" ao concluir OS com oferta "Registrar agora" para itens que falharem; ações de rede com `os_id` e aviso `exige_os` ("abra pela OS") na ficha; diagnóstico da ONU na gaveta da OS de reparo e eventos `job_rede`/`diagnostico`/`comodato`/`fotos_revisadas` na linha do tempo; botão "Marcar fotos como revisadas" no despacho. Com a OS desligada no servidor, tudo permanece inalterado (#22)

## [1.26.0] - 2026-12-13

### Adicionado

- **Checklist e fotos da OS (fatia E3)**: checklist do motivo no concluir com rascunho no aparelho, foto pela câmera comprimida no aparelho com fila e "tentar de novo", serviço prestado e recebido por, remover foto e marca de revisão no despacho, editor de checklists na config do atendimento (#17)

### Alterado

- Deploy pela integração Git da Vercel (push na main publica), sem token que expira (#18)

## [1.25.0] - 2026-12-10

### Adicionado

- **Cartão de confirmação das ações da IA** no chat do assistente: resumo do servidor, tempo restante, Confirmar e Cancelar; erros com a mesma mensagem do botão do painel; mensagem nova cancela o cartão. Aparece só com as ações ligadas no servidor (#14)

### Dependências

- eslint 10 e @eslint/js 10 juntos (#12)

## [1.24.0] - 2026-12-10

### Adicionado

- **Ordem de serviço (fatia E2 do atendimento)**: `/painel/os` com lista e agenda de 7 dias por técnico, gaveta com despacho (agendar, reagendar, equipe, cancelar), aviso ao cliente com prévia, comentários e linha do tempo; **Minhas OS** (`/painel/minhas-os`) para o técnico no celular, com a caminho, check-in, pendente e concluir; "Gerar OS" na gaveta da ocorrência. Tudo some com a OS desligada no servidor (#9)

## [1.23.0] - 2026-12-10

### Adicionado

- **Ocorrências (fatia E1 do atendimento)**: fila em `/painel/atendimento` paginada no servidor, com filtro por estado, responsável, setor, prioridade e atrasadas, e gaveta da ocorrência com linha do tempo, comentário, atender/aguardar/encerrar/cancelar, responsável e classificação; "Abrir ocorrência" na fila, na nova aba Atendimento da ficha e na conversa (origem WhatsApp, no lugar do "Virar chamado"); cadastros do atendimento em `/painel/atendimento/config`. Tudo some com o atendimento novo desligado no servidor (#6)

## [1.19.0] - 2026-12-08

### Alterado

- **Chamado dentro da conversa**: "Virar chamado" fica na conversa, que passa a mostrar o chamado ativo daquele número com Assumir e Fechar; o botão só aparece com a lista de chamados carregada e não aceita clique duplo (#62)

## [1.18.0] - 2026-12-08

### Alterado

- **ONUs na OLT**: lista paginada no servidor (50 por vez), com filtro de PON, sinal e com/sem cliente; ordem por últimas cadastradas, pior sinal ou PON; colunas de número da ONU, tipo, data de cadastro e sinal na OLT; serial no formato da etiqueta (`DB1946629D62`) com o hexadecimal embaixo. Sinal acima de −8 dBm (saturado) aparece como crítico (#60)

## [1.17.0] - 2026-12-07

### Alterado

- **Agenda** (`/agenda`) junta Instalações e Visitas técnicas; **ONUs na OLT** vira aba da Rede; **uma busca só** (o botão da topbar abre o Ctrl+K, que também acha tela por palavra antiga como "onu" ou "instalação"); `/conversas` se chama Conversas em todo lugar. Links antigos redirecionam (#57)
- **Uma página inicial**: `/` leva a Início (`/painel`) pra todo mundo; o antigo Dashboard vira **Resumo do mês** em `/cobranca/resumo` (#58)

## [1.16.0] - 2026-12-07

### Alterado

- Um painel só: as telas do antigo "Painel novo" (`/painel/*`) passam a morar na casca clássica, com menu em 6 grupos (Início, Clientes, Rede, Atendimento, Cobrança, Sistema). Seletor de POP no alto das telas que filtram por POP, pílula do WhatsApp na topbar e Ctrl/Cmd+K em qualquer tela (#55)

## [1.15.1] - 2026-12-07

### Corrigido

- Recusa do servidor que só traz `aviso` (ex.: disparo de cobrança com o bot desligado, 409) mostra o aviso em vez de "Erro na requisição" (#54)
- Teste da ficha ("visto") deixa de depender da data 06/12 (#54)

## [1.15.0] - 2026-12-07

### Adicionado

- Fatia A5: documentos do cliente, comodato, troca de titular com confirmação de quem é o novo titular e dos débitos, remover cliente, Cadastro · Configurações (lista negra, vencimentos e fidelidades ofertados) e recolhimento com equipamento devolvido (#52).

## [1.14.0] - 2026-12-06

### Adicionado

- Planos com tipo rádio, velocidades, POPs, política de bloqueio guardada, contagem de contratos e aviso de reajuste após troca de preço; dinheiro do contrato na ficha (valor diferenciado, descontos/acréscimos, isenção com meses vencidos confirmados, exceções); tela Reajuste em lote com prévia, seleção explícita e acompanhamento (#50).

## [1.13.0] - 2026-12-06

### Adicionado

- Edição por bloco na ficha (fatia A3): dados e contatos com avisos, endereços, contrato, plano e cobrança com prévia e carnê Efí, serviço/rede via "Aplicar no SGP", anotações com alerta, conflito de edição com mescla e confirmação ao fechar com edição aberta (#47).

## [1.12.0] - 2026-12-06

### Adicionado

- Assistente "Novo cliente" em 4 passos (`/painel/clientes/novo`): verificação de CPF/CNPJ (inclui alfanumérico), CEP automático, sugestão de login, prévia antes de criar, cliente existente ganha novo contrato e rascunho por usuário com validade (#46).

## [1.11.0] - 2026-12-06

### Adicionado

- Telas do cadastro próprio (A1): status do contrato e histórico na ficha do cliente; suspender, reativar e cancelar com prévia e efeitos; página Pendências do cadastro com divergências, Aplicar no SGP e recolhimentos (#44).

## [1.10.1] - 2026-12-06

### Corrigido

- Senha mínima de 6 caracteres na troca de senha (#42).

## [1.10.0] - 2026-12-06

### Adicionado

- Ações do técnico na ficha do cliente: bloco "Conexão agora" com derrubar sessão, reset, desautorizar e autorizar ONU, trocar e limpar MAC, e ver a senha PPPoE por 30 segundos (#40).
- Confirmação forte nas ações definitivas.
- POP do relatório semanal para sócios.

### Alterado

- O motivo agora é enviado nas ações de ONU.

### Observação

- As ações novas só aparecem quando o backend 1.9.0 subir; com o backend atual o bloco fica oculto.

## [1.9.0] - 2026-12-06

### Adicionado

- Login por usuário e senha; a senha única continua como entrada de emergência, com faixa vermelha na sessão (#38).
- Troca obrigatória de senha temporária antes de abrir o painel.
- Tela Equipe em `/painel/equipe`: criar contas com acesso total ou limitado por permissão, pedidos de permissão (aprovar, negar) e auditoria.
- Botão "Pedir permissão" quando falta acesso para uma ação.
- Aba Histórico na ficha do cliente.
- Menus e botões aparecem só para quem tem a permissão.

### Alterado

- SSE passa a pedir um ticket antes de conectar e a cada reconexão.

## [1.8.0] - 2026-12-06

### Adicionado

- Tela Rede em `/painel/rede`: quedas por PON, rua e POP, ONUs críticas e estado da coleta.
- Painel com online ao vivo, quedas de hoje, ONUs críticas e gráfico das últimas 24h.
- Ficha do cliente com online real, última queda e histórico de sinal.
- Grupos de clientes com contagem de online e caídos (#36).

## [1.7.0] - 2026-12-06

### Adicionado

- Tela Clientes com abas e cores de status, ficha em abas e pílula do WhatsApp (#33).

### Alterado

- Menos pedidos ao backend: SSE com debounce e maxWait, reconexão recupera os eventos perdidos e logs paginados (#34).

## [1.6.0] - 2026-12-06

### Adicionado

- Nova tela Clientes no Cockpit, em `/painel/clientes`, com filtros, agrupamento por rua, bairro ou PON e gaveta de ficha somente leitura (#31).

### Alterado

- O item de menu antigo "Clientes" passou a se chamar "Cobrados" (#31).
- CI: actions/checkout e actions/setup-node na v7.

## [1.5.0] - 2026-12-06

### Adicionado

- Telas do carnê Efí (#26): `/planos`, aba "Carnê Efí" na ficha (gerar, trocar plano/vencimento, cancelar parcelas, boas-vindas), baixa com parcela Efí no painel de datas e alertas Efí em "Precisa de você". A Efí segue desligada no servidor até ter as chaves.

### Corrigido

- Baixa de cliente sem carnê Efí igual a antes; ficha atualiza a origem do carnê logo depois de gerar.

## [1.4.0] - 2026-12-05

### Adicionado

- Painel: online (foto da cópia do SGP, com a hora), suspensos, inadimplentes e recebido no mês por POP, de `/api/gestao/metricas` (#23).

### Corrigido

- Seletor de POP acha "JME-PE" quando se escolhe "JME" (#23).

## [1.3.0] - 2026-12-05

### Adicionado
- Painel Cockpit em `/painel`: casca nova (trilha de ícones, busca Ctrl/Cmd+K, seletor de POP, status do WhatsApp; barra inferior no celular) e 4 faixas (saúde da rede, por POP, dinheiro, precisa de você). Convive com o menu atual.
- Busca global por Ctrl/Cmd+K no painel novo.

## [1.1.0] - 2026-12-05

### Adicionado
- Botão Desconectar e limpar sessão do WhatsApp, com o motivo da queda exibido no painel.
- Deploy na Vercel por GitHub Actions.
- Estrutura de engenharia: documentação em `docs/`, fluxo de contribuição, modelos de issue e PR, CI.
