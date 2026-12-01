# Proxy seguro da API Jurídico Online

A página estática usa este Worker como proxy. O Worker guarda a chave da API e exige Cloudflare Access antes de aceitar consultas. Não coloque a chave em HTML, JavaScript público ou arquivos do repositório.

## Implantação

1. Crie um Worker no Cloudflare usando `src/index.js` e `wrangler.toml`.
2. No Cloudflare Zero Trust, crie uma aplicação Access para o endereço do Worker (por exemplo, `delta-juridico-online-proxy.<subdominio>.workers.dev`) e uma política que permita somente sua conta.
3. Anote o domínio da equipe Cloudflare (ex.: `minha-equipe.cloudflareaccess.com`) e o Audience Tag da aplicação Access.
4. No diretório `api-worker`, execute `npx wrangler login`.
5. Configure os segredos, sem colocar os valores no repositório:
   - `npx wrangler secret put JURIDICO_API_KEY` — cole a chave API completa quando solicitada.
   - `npx wrangler secret put CF_ACCESS_TEAM_DOMAIN` — informe o domínio da equipe Cloudflare.
   - `npx wrangler secret put CF_ACCESS_AUD` — informe o Audience Tag da aplicação Access.
6. Publique com `npx wrangler deploy`.
7. Abra a página CNPJ + Vínculos na Central, informe a origem HTTPS do Worker e use a mesma conta autorizada no Cloudflare Access.

O Worker restringe a origem da Central, valida o JWT do Access, limita as rotas aos seis endpoints documentados, encaminha os cabeçalhos de cota e não armazena respostas. O CORS é uma proteção complementar; a autenticação Access é o controle que restringe o uso do proxy.

## Rotas cobertas

- `/api/v1/empresa/{cnpj}`
- `/api/v1/busca?q={termo}`
- `/api/v1/socio/{nome}`
- `/api/v1/socio/cpf/{6-digitos}`
- `/api/v1/due-diligence/cnpj/{cnpj}`
- `/api/v1/due-diligence/cpf/{cpf}`

A documentação pública consultada não apresenta uma rota de pesquisa processual.