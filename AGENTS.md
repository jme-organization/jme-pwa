# jme-pwa — regras de código

Painel administrativo da JME.NET. React 18 + Vite + React Router + Recharts. Fala com o backend por REST
(JWT em `Authorization: Bearer`) e SSE. Deploy estático (Vercel).

## Onde as coisas ficam
- `src/api/` cliente HTTP (auth, timeout, tratamento de sessão expirada)
- `src/pages/` telas · `src/components/` componentes · `src/contexts/` Context API
- `src/hooks/` hooks (fetch, paginação, SSE) · `src/utils/` funções puras (têm cobertura de teste)
- `src/index.css` estilos globais · `docs/` documentação do projeto

## Convenções
- Comandos: `npm run lint`, `npm test`, `npm run build`. Os três precisam passar antes do PR.
- Toda lista grande é paginada no servidor.
- Mudou rota, formato de resposta, evento SSE ou variável `VITE_*`? Confira o backend e atualize `docs/API.md`.
- Nenhum segredo no bundle: tudo que é `VITE_*` é público. Variáveis novas entram em `.env.example`.
- Commits em Conventional Commits; fluxo de branches em `CONTRIBUTING.md`.

## Piso de legibilidade
- Peso mínimo 600 em títulos e botões (300 e 400 não).
- Corpo nunca abaixo de 15px; texto de apoio nunca abaixo de 11px.
- `letterSpacing` negativo no máximo -0.5px, e só acima de 24px.
- Contraste do texto principal >= 4.5:1; `line-height` 1.4 no corpo.

## Piso de movimento
- Ação repetida muitas vezes ao dia ou disparada por teclado não anima.
- Entrada/saída com `ease-out` (`ease-in` é proibido em UI); movimento na tela com `ease-in-out`.
- Curva forte: `cubic-bezier(0.23, 1, 0.32, 1)` em UI, `cubic-bezier(0.32, 0.72, 0, 1)` em drawer.
- UI abaixo de 300ms (modal/drawer até 500ms). Nunca `scale(0)`: entre de `scale(0.9–0.97)` + opacity.
- `prefers-reduced-motion` é tratado junto com a animação.
