# Deploy — jme-pwa

Hospedagem: Vercel, plano Hobby (gratuito). O repositório é privado e de organização, então a
integração Git da Vercel não publica nesse plano. O deploy é feito pela GitHub Actions com a
Vercel CLI (`.github/workflows/deploy.yml`). O `vercel.json` tem `git.deploymentEnabled: false`
para a integração Git não tentar publicar (sem check vermelho no PR).

## Fluxo

| Evento | O que acontece |
|---|---|
| PR para `develop` ou `main` | build com as variáveis de preview e deploy de preview; a URL é comentada no PR |
| push na `main` | build com as variáveis de produção e deploy em produção (`--prod`) |

Cada job roda `vercel pull` (traz as variáveis `VITE_*` configuradas na Vercel), `vercel build` e
`vercel deploy --prebuilt`. Sem o secret `VERCEL_TOKEN`, o job só emite um aviso e termina verde.

## Secrets do repositório (Actions)

| Secret | Origem |
|---|---|
| `VERCEL_ORG_ID` | `orgId` de `.vercel/project.json` (já gravado) |
| `VERCEL_PROJECT_ID` | `projectId` de `.vercel/project.json` (já gravado) |
| `VERCEL_TOKEN` | token pessoal da Vercel (passo manual abaixo) |

## Configuração única do token

1. Criar um token em https://vercel.com/account/tokens, com escopo do time/conta dono do projeto.
2. Rodar `gh secret set VERCEL_TOKEN -R jme-organization/jme-pwa` e colar o token no prompt.
   Nunca colar o token em chat, issue ou arquivo.

## Variáveis de ambiente

Ficam só no painel da Vercel (Settings → Environment Variables), separadas por ambiente
(Production / Preview). Nenhum valor é versionado.

## Atenção

- Todo push na `main` publica em produção.
- Preview de PR vindo de fork não é publicado (fork não recebe secrets).
- Para voltar à integração Git (plano Pro ou repositório público), remover `git.deploymentEnabled`
  do `vercel.json` e este workflow.
