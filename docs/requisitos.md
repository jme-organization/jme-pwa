# Requisitos — jme-pwa

Este documento lista o que o painel faz (RF), as regras de interface e de negócio que ele aplica (RN) e as
qualidades exigidas (RNF). Um item só entra se o código ou a documentação versionada o comprova. Na matriz,
"sem teste" significa que nenhum teste automatizado prova o requisito hoje.

## Requisitos funcionais

| ID | Requisito | Prioridade |
|---|---|---|
| RF01 | O administrador entra com a senha; o token de sessão fica no navegador e segue em cada chamada à API; uma resposta 401 em qualquer chamada devolve à tela de login | alta |
| RF02 | O administrador vê o dashboard com métricas, gráficos de clientes ativos, inadimplentes e promessas, agendamentos do dia e o estado do bot; liga ou desliga o bot | alta |
| RF03 | O painel recebe atualização do backend em tempo real (SSE) sem recarregar a página | alta |
| RF04 | O administrador lista e busca clientes, abre a ficha com abas (dados, cobrança, promessa, cancelamento), edita o cliente e cria clientes e bases | alta |
| RF05 | O administrador faz busca global de clientes e vê notificações | média |
| RF06 | O administrador dispara cobrança manual escolhendo o dia de vencimento e o tipo, com confirmação antes do envio | alta |
| RF07 | O administrador acompanha inadimplentes, promessas, carnês, cancelamentos e novos clientes | alta |
| RF08 | O administrador lê e responde conversas, acompanha chamados, envia e vê boas-vindas e gerencia agendamentos | média |
| RF09 | O administrador abre anexos do atendimento (imagem e áudio) pelo painel | média |
| RF10 | O administrador vê a sincronização com o SGP, dá baixas manuais e confere listas de divergência | média |
| RF11 | O administrador opera ONUs do FTTH: vê a tabela, o diagnóstico, autoriza ONUs, vê as não autorizadas e acompanha os jobs | média |
| RF12 | O administrador conecta o WhatsApp do bot pelo QR, desconecta e reseta a sessão, com resumo da queda | alta |
| RF13 | O administrador consulta os logs do sistema | média |
| RF14 | O administrador alterna o tema claro e escuro da interface | baixa |
| RF15 | O painel valida e formata CPF, e-mail, telefone, data e valores | média |

## Regras de interface e de negócio

| ID | Regra |
|---|---|
| RN01 | Ação que dispara cobrança, desconecta o WhatsApp ou apaga dado pede confirmação antes de executar. Parte das telas ainda usa a caixa de confirmação nativa do navegador, não o modal do painel |
| RN02 | Quando a cobrança do dia já saiu, o modal de disparo avisa; reenviar exige marcar o disparo forçado de forma explícita |
| RN03 | Telefone aparece sem o sufixo do WhatsApp e sem o código do país (55) inicial; vazio aparece como traço |
| RN04 | Estado de conexão sem informação, ou vindo de um backend antigo que não manda o campo, não mostra queda nem tempo fora |

## Requisitos não funcionais

| ID | Categoria | Requisito | Como é verificado |
|---|---|---|---|
| RNF01 | Segurança | A chave de administrador não vai para o bundle do navegador; a sessão usa o token do login, enviado como `Authorization: Bearer` | revisão de `src/api/client.js`; sem teste automatizado |
| RNF02 | Segurança | O painel não renderiza HTML bruto vindo do sistema | busca por `dangerouslySetInnerHTML` no `src/` sem ocorrência; revisão em PR; sem teste automatizado |
| RNF03 | Qualidade | Lint (ESLint) e testes (Vitest) passam em Node 20 e 22 quando o PR muda código | job `testes` do CI (`npm run lint`, `npm test`); pula PR que só mexe em documentação |
| RNF04 | Segurança | Nenhum segredo no histórico do git; nenhuma dependência com vulnerabilidade alta | job `seguranca` do CI: Gitleaks e `npm audit --audit-level=high` |
| RNF05 | Usabilidade | Texto com peso mínimo 600 em título e botão, corpo de no mínimo 15px, apoio de no mínimo 11px e contraste de 4.5:1 no texto principal | piso de legibilidade em `AGENTS.md`; revisão visual; sem teste automatizado |
| RNF06 | Operação | Todo PR gera preview na Vercel; o push na `main` publica a produção | `.github/workflows/deploy.yml` e `docs/deploy.md`; sem teste automatizado |

## Matriz de rastreabilidade

Cada requisito aponta para o caso de uso, a história, a issue, o código e o arquivo de teste que o prova.
Teste novo de requisito entra aqui no mesmo PR. Requisito sem teste automatizado está marcado "sem teste".
"—" na coluna Issue quer dizer que nenhuma issue acompanha o item.

| Requisito | Caso de uso | História | Issue | Código | Teste |
|---|---|---|---|---|---|
| RF01 | UC01 | US01 | — | `src/pages/login.jsx`, `src/contexts/AuthContext.jsx`, `src/api/client.js` | sem teste |
| RF02 | UC02 | US02 | — | `src/pages/dashboard.jsx`, `src/components/DonutClientes.jsx`, `src/components/PainelDatas.jsx`, `src/App.jsx` | sem teste |
| RF03 | UC02 | US02 | — | `src/hooks/useSSEData.js`, `src/App.jsx` | sem teste |
| RF04 | UC05 | US05 | — | `src/pages/clientes.jsx`, `src/components/ficha/`, `src/components/ModalEditarCliente.jsx`, `src/components/ModalNovoClientebase.jsx`, `src/components/ModalCriarBase.jsx` | sem teste |
| RF05 | UC05 | US05 | — | `src/components/BuscaGlobal.jsx`, `src/contexts/NotificationContext.jsx` | sem teste |
| RF06 | UC03 | US03 | — | `src/pages/cobranca.jsx` | sem teste |
| RF07 | UC04 | US04 | — | `src/pages/inadimplentes.jsx`, `src/pages/promessas.jsx`, `src/pages/carne.jsx`, `src/pages/cancelamentos.jsx`, `src/pages/novos.jsx` | sem teste |
| RF08 | UC06 | US06 | — | `src/pages/conversas.jsx`, `src/pages/chamados.jsx`, `src/pages/boasvindas.jsx`, `src/pages/agendamentos.jsx` | sem teste |
| RF09 | UC06 | US06 | — | `src/components/AnexoMensagem.jsx` | sem teste |
| RF10 | UC07 | US07 | — | `src/pages/sgp.jsx`, `src/components/sgp/` | sem teste |
| RF11 | UC08 | US08 | — | `src/pages/onus.jsx`, `src/components/fttx/` | sem teste |
| RF12 | UC09 | US09 | #9 | `src/pages/qr.jsx`, `src/components/ModalResetSessao.jsx`, `src/utils/conexaoWhatsapp.js` | `src/components/ModalResetSessao.test.jsx`, `src/utils/conexaoWhatsapp.test.js` |
| RF13 | UC02 | US02 | — | `src/pages/logs.jsx` | sem teste |
| RF14 | UC02 | US02 | — | `src/contexts/ThemeContext.jsx`, `src/components/Topbar.jsx` | sem teste |
| RF15 | UC05 | US05 | — | `src/utils/validadores.js`, `src/utils/formatadores.js` | `src/utils/validadores.test.js`, `src/utils/formatadores.test.js` |
| RN01 | UC03 | US03 | — | `src/pages/cobranca.jsx`, `src/pages/carne.jsx`, `src/pages/qr.jsx`, `src/pages/agendamentos.jsx`, `src/pages/cancelamentos.jsx` | `src/components/ModalResetSessao.test.jsx` (só o reset de sessão) |
| RN02 | UC03 | US03 | — | `src/pages/cobranca.jsx` | sem teste |
| RN03 | UC05 | US05 | — | `src/utils/formatadores.js` | `src/utils/formatadores.test.js` |
| RN04 | UC09 | US09 | #9 | `src/utils/conexaoWhatsapp.js` | `src/utils/conexaoWhatsapp.test.js` |
| RNF01 | transversal | — | — | `src/api/client.js` | sem teste |
| RNF02 | transversal | — | — | `src/` | sem teste |
| RNF03 | transversal | — | #2, #3 | `.github/workflows/ci.yml`, `package.json` | job `testes` (CI) |
| RNF04 | transversal | — | #2 | `.github/workflows/ci.yml` | job `seguranca` (CI) |
| RNF05 | transversal | — | — | `AGENTS.md` | sem teste |
| RNF06 | transversal | — | #5 | `.github/workflows/deploy.yml`, `docs/deploy.md` | sem teste |

## Casos de uso e histórias

Os casos de uso estão em `casos-de-uso.md` (UC01 a UC09) e as histórias em `user-stories.md` (US01 a US09).
