# Casos de uso — jme-pwa

Os atores são o administrador do painel (ADM), o backend `jme-back` (API) e o bot de WhatsApp (BOT).
Cada caso de uso aponta para os requisitos que cobre (ver `requisitos.md`).

## UC01 — entrar no painel

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF01, RNF01 |
| Pré-condição | backend no ar e senha de administrador configurada |
| Pós-condição | painel aberto com sessão; chamadas seguintes levam o token |

**Fluxo principal**

1. ADM abre o painel e cai na tela de login.
2. ADM informa a senha.
3. O painel guarda o token e abre o dashboard.

**Fluxos alternativos**

- **A1 — sessão já existente.** Se o token guardado ainda vale, o painel abre direto no dashboard.

**Fluxos de exceção**

- **E1 — senha errada.** O login é recusado e a tela de login continua.
- **E2 — sessão expirada.** Qualquer 401 no meio do uso devolve à tela de login (RF01).

## UC02 — acompanhar o painel em tempo real

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF02, RF03, RF13, RF14 |
| Pré-condição | sessão aberta |
| Pós-condição | ADM vê o estado atual do sistema |

**Fluxo principal**

1. ADM abre o dashboard com métricas, gráficos e estado do bot.
2. O painel recebe as mudanças do backend pela conexão SSE e atualiza a tela.
3. ADM consulta os logs quando precisa.

**Fluxos alternativos**

- **A1 — tema.** ADM alterna entre tema claro e escuro pela barra superior.
- **A2 — ligar ou desligar o bot.** ADM liga ou desliga o bot pelo painel; o estado real volta pela conexão SSE.

**Fluxos de exceção**

- **E1 — sem exceção específica documentada.** Erros seguem o tratamento do cliente de API do painel (`src/api/client.js`).

## UC03 — cobrar pelo painel

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF06, RN01, RN02 |
| Pré-condição | sessão aberta; bot ligado |
| Pós-condição | cobrança enviada ou cancelada; resultado mostrado na tela |

**Fluxo principal**

1. ADM escolhe o dia de vencimento e o tipo de cobrança.
2. ADM confirma no modal.
3. O painel envia o disparo ao backend e mostra o resultado.

**Fluxos alternativos**

- **A1 — cancelar.** No passo 2, ADM cancela e nada é enviado.
- **A2 — já disparada no dia.** O modal avisa que a cobrança já saiu; ADM reenvia só marcando o disparo forçado (RN02).

**Fluxos de exceção**

- **E1 — bot desligado.** O backend recusa o disparo em lote e o painel mostra a recusa.

## UC04 — acompanhar a carteira

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF07 |
| Pré-condição | sessão aberta |
| Pós-condição | ADM vê inadimplentes, promessas, carnês, cancelamentos e novos clientes |

**Fluxo principal**

1. ADM abre a tela de carteira que precisa (inadimplentes, promessas, carnês, cancelamentos ou novos).
2. O painel lista os clientes do recorte.
3. ADM abre a ficha de um cliente para agir.

**Fluxos alternativos**

- **A1 — ação na lista.** ADM age sobre o cliente pela própria lista (cancelar, dar baixa ou registrar).

**Fluxos de exceção**

- **E1 — sem exceção específica documentada.** Erros de chamada seguem o tratamento do cliente de API do painel (`src/api/client.js`).

## UC05 — cadastrar e editar cliente

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF04, RF05, RF15, RN03 |
| Pré-condição | sessão aberta |
| Pós-condição | cliente criado ou editado com dados válidos |

**Fluxo principal**

1. ADM cria uma base ou escolhe uma existente.
2. ADM cadastra o cliente ou abre a ficha para editar.
3. O painel valida CPF, e-mail e telefone antes de enviar.
4. ADM confere o cliente na listagem.

**Fluxos alternativos**

- **A1 — busca global.** ADM busca o cliente pelo nome ou pelo CPF na busca global.

**Fluxos de exceção**

- **E1 — CPF ou telefone inválido.** O painel recusa o envio com a validação do campo (RF15).

## UC06 — atender conversa e ver anexo

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF08, RF09 |
| Pré-condição | sessão aberta; bot conectado |
| Pós-condição | resposta enviada ou anexo visualizado |

**Fluxo principal**

1. ADM abre uma conversa da caixa de entrada.
2. ADM lê as mensagens e escreve uma resposta.
3. ADM envia a resposta.

**Fluxos alternativos**

- **A1 — anexo.** ADM abre a imagem ou o áudio do cliente; o painel busca o arquivo com a sessão autenticada (RF09).
- **A2 — chamado e agendamento.** ADM acompanha chamados e agendamentos da mesma área.

**Fluxos de exceção**

- **E1 — sem exceção específica documentada.** Erros seguem o tratamento do cliente de API do painel.

## UC07 — conferir a sincronização com o SGP

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF10 |
| Pré-condição | sessão aberta |
| Pós-condição | ADM conhece divergências e deu as baixas necessárias |

**Fluxo principal**

1. ADM abre a tela do SGP e vê o painel de sincronização.
2. ADM confere as listas de divergência.
3. ADM dá baixa manual quando o pagamento foi feito fora do SGP.

**Fluxos alternativos**

- **A1 — revisão de baixa.** ADM desfaz uma baixa manual feita por engano, pela ação de reverter.

**Fluxos de exceção**

- **E1 — sem exceção específica documentada.** Erros seguem o tratamento do cliente de API do painel.

## UC08 — operar ONU pelo painel

| Campo | Valor |
|---|---|
| Ator principal | ADM ou técnico |
| Requisitos | RF11 |
| Pré-condição | sessão aberta |
| Pós-condição | ONU autorizada ou erro mostrado na fila de jobs |

**Fluxo principal**

1. ADM abre a tabela de ONUs e escolhe uma ONU.
2. ADM vê o diagnóstico e a recomendação.
3. ADM autoriza a ONU e acompanha o job até o fim.

**Fluxos alternativos**

- **A1 — não autorizadas.** ADM vê as ONUs ainda não autorizadas e age sobre elas.

**Fluxos de exceção**

- **E1 — sem exceção específica documentada.** Erros seguem o tratamento do cliente de API do painel.

## UC09 — reconectar o WhatsApp do bot

| Campo | Valor |
|---|---|
| Ator principal | ADM |
| Requisitos | RF12, RN01, RN04 |
| Pré-condição | sessão aberta |
| Pós-condição | bot conectado, ou sessão resetada e pronta para novo QR |

**Fluxo principal**

1. ADM abre a tela de conexão e vê o estado e o tempo da queda.
2. ADM escaneia o QR para parear o bot.
3. Com o bot conectado, o painel mostra o estado como online.

**Fluxos alternativos**

- **A1 — desconectar.** ADM desconecta o bot pelo botão, com confirmação.
- **A2 — resetar sessão.** Se a conexão não volta, ADM reseta a sessão; o modal avisa que será preciso escanear o QR de novo, e o reset só roda ao confirmar.

**Fluxos de exceção**

- **E1 — cancelar o reset.** Se ADM cancela o modal, nada é apagado.
- **E2 — estado sem informação.** Backend antigo ou sem o campo de conexão não mostra queda (RN04).
