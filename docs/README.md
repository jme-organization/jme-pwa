# Documentação

Índice dos documentos do projeto, com a versão do sistema em que cada um foi alterado por último.
Ordem sugerida para quem chega agora: termo de abertura, requisitos, user stories e casos de uso.

| Documento | O que tem | Versão | Atualizado em |
|---|---|---|---|
| [project-charter.md](project-charter.md) | Termo de abertura: problema, objetivo, escopo, fora do escopo, partes interessadas, critérios de sucesso, riscos e marcos | 0.1.0 | 05/12/2026 |
| [requisitos.md](requisitos.md) | Requisitos funcionais (RF), regras de interface e de negócio (RN), não funcionais (RNF) e a matriz de rastreabilidade até o teste | 0.1.0 | 05/12/2026 |
| [user-stories.md](user-stories.md) | Histórias de usuário com critérios de aceite em Gherkin | 0.1.0 | 05/12/2026 |
| [casos-de-uso.md](casos-de-uso.md) | Casos de uso com fluxo principal, alternativos e de exceção | 0.1.0 | 05/12/2026 |
| [deploy.md](deploy.md) | Onde está publicado, variáveis, limites do plano e como refazer | 0.1.0 | 05/12/2026 |
| [adr/](adr/) | Decisões de arquitetura, uma por arquivo | 0.1.0 | 05/12/2026 |

## Outros documentos deste repositório

Documentos de apoio já existentes, anteriores a esta especificação. Onde contradizem `requisitos.md`,
vale o requisito: os arquivos abaixo precisam de revisão.

| Documento | O que tem |
|---|---|
| [API.md](API.md) | Contrato com o backend (rotas e formatos) |
| [PATTERNS.md](PATTERNS.md) | Padrões de código |
| [PENDING.md](PENDING.md) | Backlog priorizado |
| [CURRENT_STATE.md](CURRENT_STATE.md) | Estado do projeto (datado de 2026-05; desatualizado) |
| [AI_HANDOFF.md](AI_HANDOFF.md) | Contexto para quem chega ao projeto |
| [CHANGELOG.md](../CHANGELOG.md) | O que mudou em cada versão (fora desta pasta) |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Fluxo de Git (fora desta pasta) |

## Regra de sincronização docs ↔ código

1. **PR que muda comportamento muda o documento no mesmo PR.** Regra nova ou alterada (RF, RN, RNF) atualiza
   `requisitos.md`; tela nova atualiza `requisitos.md` e os casos de uso; contrato com o backend atualiza `API.md`.
2. **Teste novo de requisito entra na matriz de rastreabilidade** com o nome exato do arquivo de teste.
3. **Documento novo entra neste índice.**
4. Ao mexer num documento, atualizar a linha dele aqui (versão e data).
5. **Decisão difícil de desfazer** (autenticação, formato de dado, hospedagem) vira um ADR em `adr/`.
