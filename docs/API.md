# API.md

Documentação das APIs utilizadas pelo frontend JME-BOT.

## Autenticação

Todas as requisições REST devem incluir o header:

```
x-api-key: <VITE_ADMIN_API_KEY>
```

## Endpoints

### Cobranças

#### GET /api/cobrar/agenda
Busca a agenda de cobranças do mês atual.

**Resposta:**
```json
{
  "diaAtual": 9,
  "pendencia": {
    "dia": 8,
    "mes": 5,
    "motivoBloqueio": "manutencao",
    "entradas": [
      { "data": "08", "tipo": "lembrete" }
    ]
  },
  "agenda": {
    "10": [
      { "data": "10", "tipo": "lembrete" },
      { "data": "10", "tipo": "atraso" }
    ],
    "20": [
      { "data": "20", "tipo": "lembrete" }
    ]
  }
}
```

#### POST /api/cobrar/manual
Dispara cobranças manualmente.

**Headers:**
- `Content-Type: application/json`
- `x-api-key: <VITE_ADMIN_API_KEY>`

**Body:**
```json
{
  "data": "10",
  "tipo": "lembrete",
  "forcar": false
}
```

**Parâmetros:**
- `data` (string): Dia do vencimento (ex: "10", "20", "30")
- `tipo` (string, opcional): Tipo de cobrança. Valores:
  - `"lembrete"` - Lembrete (D-1)
  - `"atraso"` - Atraso
  - `"atraso_final"` - Atraso Final
  - `"limite"` - Limite (suspensão hoje)
  - `"reconquista"` - Reconquista
  - `"reconquista_final"` - Reconquista Final
  - `undefined` ou omitido - Automático (por data)
- `forcar` (boolean, opcional): Forçar disparo mesmo que já tenha sido realizado

**Resposta (Sucesso):**
```json
{
  "ok": true
}
```

**Resposta (Já Disparado):**
```json
{
  "ok": false,
  "jaDisparado": true,
  "aviso": "Cobrança do dia 10 já foi disparada hoje às 10:30"
}
```

**Resposta (Erro):**
```json
{
  "ok": false,
  "erro": "Mensagem de erro"
}
```

#### GET /api/logs/cobrancas?limit=20
Busca logs das últimas cobranças enviadas.

**Query Params:**
- `limit` (opcional): Número máximo de registros (padrão: 20)

**Resposta:**
```json
[
  {
    "nome": "João Silva",
    "data_vencimento": "10",
    "enviado_em": "2026-05-09T10:30:00Z"
  }
]
```

### WhatsApp

#### POST /api/whatsapp/desconectar
Desconecta a sessão do WhatsApp.

**Headers:**
- `Content-Type: application/json`
- `x-api-key: <VITE_ADMIN_API_KEY>`

**Resposta:**
```json
{
  "ok": true
}
```

#### POST /api/whatsapp/resetar-sessao
Deleta a sessão salva do WhatsApp e força geração de novo QR Code.

**Headers:**
- `Content-Type: application/json`
- `x-api-key: <VITE_ADMIN_API_KEY>`

**Resposta:**
```json
{
  "ok": true
}
```

#### GET /qr
Retorna o QR Code para conexão do WhatsApp.

**Query Params:**
- `t` (opcional): Timestamp para evitar cache

**Resposta:**
- Imagem PNG do QR Code

### Status Stream

#### GET /api/status-stream
Stream SSE (Server-Sent Events) para atualizações em tempo real do dashboard.

**Eventos:**
```json
{
  "online": true,
  "iniciadoEm": "2026-05-09T08:00:00Z"
}
```

### Atendimento — ocorrências (fatia E1)

Contrato completo no `docs/API.md` do backend (seção "Ocorrências — atendimento novo"). Atrás da flag
`ATENDIMENTO_V2_ENABLED`: desligada, tudo em `/api/atendimento` responde **503** `atendimento_desligado`;
backend antigo responde **404**. Nos dois casos o painel esconde o atendimento novo e a conversa mantém o
"Virar chamado" (`POST /api/conversas/:numero/chamado`).

O que o painel usa:

| Método | Rota | Onde |
|---|---|---|
| GET | `/api/atendimento/config` | porta da fatia (200 = ligado) e cadastros dos formulários; guardado 60 s por sessão |
| PUT | `/api/atendimento/config/:tipo` | `/painel/atendimento/config` (`{ versao, itens }` ou, no `sla`, `{ versao, valores }`) |
| GET | `/api/atendimento/ocorrencias` | fila e aba Atendimento da ficha: `status` (ou `em_aberto`), `setor`, `prioridade`, `responsavel_id`, `contrato_id`, `atrasadas=1`, `pop`, `limite`, `cursor` (= `proximo` da página anterior) |
| POST | `/api/atendimento/ocorrencias` | abrir (fila, ficha, conversa com `origem: 'whatsapp'` + `conversa_numero`); `chave` de idempotência por folha aberta |
| GET | `/api/atendimento/ocorrencias/:id` | gaveta da ocorrência (+ `eventos`) |
| POST | `/api/atendimento/ocorrencias/:id/status` · `/responsavel` · `/comentarios` | ações da gaveta (`versao`; comentário com `chave`) |
| PATCH | `/api/atendimento/ocorrencias/:id` | classificar (`versao`) |

**SSE:** evento `update` com `recurso: 'ocorrencias'` — a fila relê a 1ª página com 30 s de espera, a gaveta com 10 s.

### Atendimento — ordens de serviço (fatia E2)

Contrato completo no `docs/API.md` do backend (seção "Ordens de serviço — atendimento novo"). Atrás da flag
`OS_ENABLED`: desligada, toda rota de OS responde **404** `os_desligada` antes da porta de permissão (com
`ATENDIMENTO_V2_ENABLED` desligada, **503**). Nos dois casos o painel esconde menu, Ctrl+K e o bloco de OS da
gaveta da ocorrência; as ocorrências seguem iguais. Não há rota de "config" da OS: a porta é uma sonda
(`GET /api/atendimento/os?limite=1` para quem tem `os.ver`/`os.despachar`, `GET /os/minhas` para quem só
executa), guardada 60 s por sessão. 400 (ex.: `pops_demais`) ou 403 com permissão nomeada = ligada.

| Método | Rota | Onde |
|---|---|---|
| GET | `/api/atendimento/os` | `/painel/os` (lista e agenda de 7 dias com `de`+`ate`), bloco da ocorrência (`ocorrencia_id`): `status` (ou `em_aberto`), `motivo`, `tecnico_id`, `pop`, `limite`, `cursor` |
| GET | `/api/atendimento/os/minhas` | `/painel/minhas-os` (técnico no celular) |
| GET | `/api/atendimento/os/tecnicos?pop=` | quem pode entrar na equipe (`os.despachar`; `pop` = POP da OS ou do topo). 404 sem `os_desligada` (backend antigo): usa os técnicos das OS já carregadas |
| GET | `/api/atendimento/os/:id` | gaveta da OS (`?os=<id>`, + `eventos`) |
| POST | `/api/atendimento/ocorrencias/:id/os` | "Gerar OS" na gaveta da ocorrência (`chave`); mostra a `sobreposicao` |
| POST | `/api/atendimento/os/:id/agendar` · `/atribuir` · `/cancelar` | despacho na gaveta (`versao`); `sobreposicao` vira aviso, nunca bloqueio |
| POST | `/api/atendimento/os/:id/a-caminho` · `/checkin` · `/pendente` · `/concluir` | execução (`versao`); `geo` só no check-in e no check-out, pedido ao navegador no toque; negado = `motivo_sem_gps` |
| POST | `/api/atendimento/os/:id/comentarios` | comentário (`chave`) |
| GET | `/api/atendimento/os/:id/aviso?modelo=` | prévia do aviso: mostra só os `modelos` que a resposta permite |
| POST | `/api/atendimento/os/:id/avisar` | envia o aviso (`chave` por modelo+texto; 502/503 tenta de novo com a mesma) |

409 `versao` devolve `atual`: a folha fica aberta com o texto digitado, mostra o status e a versão nova, e o
próximo toque usa a versão nova. O texto de concluir e de pendente fica no `localStorage` até gravar.

**SSE:** evento `update` com `recurso: 'os'` — lista e Minhas OS releem com 30 s de espera, a gaveta com 10 s.

### Atendimento — checklist e fotos da OS (fatia E3)

| Método | Rota | Onde |
|---|---|---|
| GET | `/api/atendimento/os/:id` | `checklist: { itens, faltando, limite_fotos }`: campos da folha Concluir (a Minhas OS busca ao abrir a folha) |
| POST | `/api/atendimento/os/:id/concluir` | + `checklist` (rascunho do aparelho), `recebido_por: { nome, parentesco? }`, `justificativa_sem_foto` (só com o armazenamento fora). 409 `checklist_incompleto` mostra `faltando` e mantém o rascunho; `ignorados` vira aviso |
| POST | `/api/atendimento/os/:id/fotos` | foto da câmera comprimida no aparelho (JPEG, lado ≤ 1600 px, alvo 1,5 MB): `{ chave, conteudo_base64, item_id?, nome_arquivo? }`. Fila por foto, mesma `chave` em toda tentativa; rede/5xx/`arquivo_incompleto` = "Tentar de novo", 413/415/409 = recusada, 503 `armazenamento_*` = pede justificativa |
| GET | `/api/atendimento/os/:id/fotos` | bloco "Checklist e fotos" da gaveta (só quando `fotos_total > 0`); URL assinada de 5 min, "Recarregar fotos" quando vence |
| POST | `/api/atendimento/os/:id/fotos/:foto/remover` | "Tirar foto" do despacho (`os.despachar`), `{ motivo }` |
| PUT | `/api/atendimento/config/checklists` | aba "Checklists da OS" da config: `{ versao, valores: { <motivo>: itens } }`, só o motivo editado |

`fotos_dispensadas.revisar` = marca "Revisar fotos" na lista e na gaveta. O `POST /os/:id/checklist` não é usado: as
respostas vão no concluir, para funcionar com sinal ruim.

### Atendimento — ligações da OS com cadastro, recolhimento, comodato e rede (fatia E4)

Atrás de `OS_ENABLED`: com a OS desligada no servidor, wizard, recolhimento e ficha ficam exatamente como antes.

| Método | Rota | Onde |
|---|---|---|
| POST | `/api/cadastro/clientes` · `/clientes/:id/contratos` | + `instalacao: true \| { prioridade?, descricao?, tecnico_id?, auxiliares?, data?, janela?, hora? }` no passo Conferir do wizard (só com `os.despachar` e OS ligada); resposta traz `instalacao: { ok, os, ocorrencia, sobreposicao }` (ou `{ ok: false, erro }`) |
| POST | `/api/atendimento/contratos/:id/instalacao` | "Gerar OS de instalação agora" na tela de resultado do wizard caso a OS tenha falhado sem desfazer o cadastro (`chave`) |
| POST | `/api/atendimento/recolhimentos/:id/os` | "Gerar OS de retirada" na aba Recolhimentos (`os.despachar`, `chave`, equipe/agenda opcionais); 409 `recolhimento_com_os` mostra o link para a OS aberta |
| POST | `/api/atendimento/os/:id/concluir` | + `comodato: [{ tipo, modelo?, serial?, mac?, observacao? }]` (instalação e troca de equipamento) e `comodato_devolvido: true` (OS gerada de recolhimento). Resposta traz `comodato[]`, `recolhimento` e `ofertas` (`registrar_comodato` vira botão "Registrar agora" → `POST /api/cadastro/contratos/:id/comodato`, além de links para ativar contrato, devolver comodato e editar endereço) |
| POST | `/api/atendimento/os/:id/fotos/revisao` | "Marcar fotos como revisadas" no bloco Checklist e fotos da gaveta (`os.despachar`, `{ versao, nota? }`) |
| GET | `/api/rede/servico/:contratoId` | `exige_os: [...]`: na ficha trava as ações exigidas com "abra pela OS"; na gaveta da OS libera (usando `os.sgp_contrato_id` de `GET /api/atendimento/os/:id`, com fallback em `GET /api/cadastro/contratos/:id` só no backend antigo) e manda `os_id` em `/api/rede/sessao/derrubar`, `/api/rede/servico/mac`, `/api/fttx/operacao` e `/api/fttx/autorizar` (linha do tempo recebe `job_rede`) |

Na abertura da OS de reparo, `os.diagnostico` (retrato da ONU gravado pelo servidor) aparece no bloco "Diagnóstico da ONU na abertura" e no evento `diagnostico` da linha do tempo.

## Tipos de Cobrança

| Tipo | Descrição | Timing |
|------|-----------|--------|
| `lembrete` | Lembrete | D-1 |
| `atraso` | Atraso | D+3 |
| `atraso_final` | Atraso Final | D+5 |
| `limite` | Limite (suspensão hoje) | D+? |
| `reconquista` | Reconquista | D+7 |
| `reconquista_final` | Reconquista Final | D+10 |

## Assistente: ações com confirmação

Com `IA_ACOES_ENABLED` no servidor, `POST /api/ia/chat` pode trazer `acao_pendente: { id, resumo, expira_em }`
(sem a flag o campo não existe). O painel mostra o `resumo` e chama, com timeout de 45 s e sem corpo:

- `POST /api/ia/acoes/:id/confirmar` e `POST /api/ia/acoes/:id/cancelar` — 200 `{ ok, mensagem, acao }`.
- Recusas mantêm o status do botão: 403 `precisa_permissao`/`outra_pessoa`, 409 `expirada`/`ja_<estado>`/`acao_alterada`,
  429 `limite`, 503 `ia_acoes_desligada`, 502 `execucao_falhou`. Nenhuma derruba a sessão.

## Erros Comuns

| Código | Descrição |
|--------|-----------|
| `401` | API Key inválida ou ausente |
| `500` | Erro interno do servidor |
| `503` | Serviço indisponível (manutenção) |

## Notas

- Todas as datas estão em UTC
- O backend está hospedado no Railway
- As mensagens de cobrança são salvas no banco e enviadas em background pelo WhatsApp
- O QR Code atualiza automaticamente a cada 20 segundos quando offline
- Disparos já realizados retornam `jaDisparado: true` com aviso, permitindo forçar novo disparo