# Termo de abertura — jme-pwa

## Problema

A JME.NET opera cobrança, promessas, carnês, atendimento e a conexão do WhatsApp do bot em dois lugares: o
SGP e o próprio sistema de cobrança. Sem um painel único, a cobrança, a conferência dos pagamentos e a
reconexão do WhatsApp dependiam de acesso direto ao servidor e de conferência manual de cada cliente.

## Objetivo

O dono e os administradores operam cobrança, promessas, carnês, atendimento, ONUs e a conexão do WhatsApp a
partir de um navegador, e veem as mudanças do backend sem recarregar a tela (atualização por SSE).

## Escopo (entra)

- Tela de login com a senha de administrador.
- Dashboard com métricas, gráficos, agendamentos do dia e estado do bot.
- Clientes e bases: lista, busca, ficha com abas, criação e edição.
- Cobrança manual por dia de vencimento e tipo, com confirmação.
- Telas de carteira: inadimplentes, promessas, carnês, cancelamentos e novos clientes.
- Conversas (leitura e resposta manual), chamados, boas-vindas, agendamentos e logs.
- Sincronização com o SGP: painel de sincronização, baixas manuais e listas de conferência.
- ONUs do FTTH: tabela, diagnóstico, autorização e fila de operações.
- Conexão do WhatsApp: QR, desconexão e reset de sessão.

## Fora do escopo (não entra nesta versão)

- Painel para o cliente final: o painel é só para administração.
- Usuários individuais e perfis de acesso: entra um administrador por vez.
- Exportação de dados (CSV, Excel) e busca avançada com filtros: estão no backlog (`docs/PENDING.md`).
- Testes de ponta a ponta com navegador: estão no backlog.
- Migração para TypeScript ou Next.js: sugestão em avaliação, sem decisão.
- Atendimento automático: o painel lê e responde à mão; o bot não responde sozinho.

## Partes interessadas

| Quem | Papel | O que precisa |
|---|---|---|
| dono | decisor e usuário principal | cobrar com segurança, acompanhar pagamentos, ver a conexão do bot |
| administradores | operam carteira, chamados e agendamentos | telas rápidas e confirmação antes de ações que disparam cobrança |
| atendentes e técnicos | operam conversas e ONUs | listas atualizadas e estado de cada operação |
| equipe de desenvolvimento | mantém o painel | testes, lint, deploy de preview e produção |
| `jme-back` (sistema irmão) | fornece a API e o SSE | contrato de rotas e eventos respeitado dos dois lados |

## Critérios de sucesso

- Toda cobrança manual passa pela confirmação da tela antes do envio (`src/pages/cobranca.jsx`).
- O painel recebe as mudanças do backend sem recarregar a página (`src/hooks/useSSEData.js`).
- Lint e testes passam no CI em Node 20 e 22 quando o PR muda código (RNF03).
- Todo PR gera um preview na Vercel; o push na `main` publica a produção (RNF06).

## Riscos

| Risco | Probabilidade | Impacto | Resposta |
|---|---|---|---|
| Lista de tipos de cobrança duplicada no front (`src/pages/cobranca.jsx`), contrariando a regra de não duplicar; uma mudança no back pode deixar tipo de fora | média | alto | a lista vem da API; até lá, qualquer tipo novo entra nos dois lados no mesmo PR |
| Dependências com vulnerabilidade alta ou crítica | média | alto | issue #4 para corrigir; `npm audit --audit-level=high` no CI (RNF04) |
| Telas sem teste automatizado: só utilitários e um modal têm testes | alta | médio | issue #3 começou o Vitest; cada tela nova entra com teste |
| Confirmação feita por `confirm()` nativo em parte das telas (carnê, agendamentos, cancelamentos, base) | média | médio | trocar por modal, como em `ModalResetSessao`; o backlog já lista |
| Token de sessão guardado no navegador: se houver script injetado, ele lê o token | baixa | alto | o painel não renderiza HTML bruto (RNF02); a chave de administrador saiu do bundle (RNF01) |
| Documentação antiga contradiz o código (backend em Railway, `x-api-key`, `VITE_ADMIN_API_KEY`) | alta | médio | este conjunto de documentos prevalece; os arquivos antigos de `docs/` precisam de revisão |

## Marcos

| Versão | Entrega |
|---|---|
| v0.1.0 | Especificação e estrutura do projeto: termo de abertura, requisitos, histórias e casos de uso (issue #6) |
