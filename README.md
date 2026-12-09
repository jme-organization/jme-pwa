# jme-pwa

Painel administrativo da JME.NET, provedora de internet: clientes, cobrança, agendamentos, chamados e
operação de rede. Aplicação web (React) que consome a API do backend por REST e recebe atualizações em
tempo real por SSE.

> O código é público apenas para leitura. Veja [LICENSE](LICENSE).

## Stack
React 18, Vite, React Router, Recharts, React Icons. Testes com Vitest e Testing Library; lint com ESLint.

## Rodar localmente
Requer Node 20 ou superior e um backend da API acessível.

```bash
npm ci
cp .env.example .env.local   # ajuste VITE_API_URL se necessário
npm run dev                  # http://localhost:5173
```

Em desenvolvimento, chamadas a `/api` passam por proxy para `http://localhost:3001`.

### Variáveis de ambiente
| Variável | Descrição |
|---|---|
| `VITE_API_URL` | URL base da API. Vazia = mesma origem. É pública (vai no bundle): nunca coloque segredo aqui. |

## Testes e qualidade
```bash
npm run lint
npm test
npm run test:coverage
```

## Build
```bash
npm run build     # saída em dist/
npm run preview
```
O resultado é estático e pode ser servido por qualquer CDN (há um `vercel.json` com o rewrite de SPA).

## Documentação
Requisitos, casos de uso e decisões de arquitetura estão em [`docs/`](docs/README.md).
Fluxo de contribuição: [CONTRIBUTING.md](CONTRIBUTING.md). Histórico de versões: [CHANGELOG.md](CHANGELOG.md).

## Licença
Proprietária, todos os direitos reservados ([LICENSE](LICENSE)).
