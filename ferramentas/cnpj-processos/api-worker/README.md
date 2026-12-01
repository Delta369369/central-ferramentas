# Proxy seguro da API Jurídico Online

Este Worker mantém a chave da API no servidor. A página estática do GitHub Pages chama este Worker; nunca coloque a chave em HTML, JavaScript público ou arquivos do repositório.

## Configuração

1. Instale Node.js e Wrangler, ou crie um Worker no painel Cloudflare e envie `src/index.js`.
2. Faça login no Wrangler com `npx wrangler login`.
3. Configure o segredo sem incluí-lo em comandos salvos no repositório: `npx wrangler secret put JURIDICO_API_KEY`. Cole a chave completa quando o Wrangler solicitar.
4. Publique com `npx wrangler deploy`.
5. Copie a origem HTTPS gerada, como `https://delta-juridico-online-proxy.<subdominio>.workers.dev`, e informe-a no campo “Endereço do servidor intermediário seguro” da página.

O Worker só aceita GET para as seis rotas documentadas, restringe a origem ao GitHub Pages da Central, não repassa a chave ao navegador e não armazena respostas.

## Rotas cobertas

- `/api/v1/empresa/{cnpj}`
- `/api/v1/busca?q={termo}`
- `/api/v1/socio/{nome}`
- `/api/v1/socio/cpf/{6-digitos}`
- `/api/v1/due-diligence/cnpj/{cnpj}`
- `/api/v1/due-diligence/cpf/{cpf}`

A documentação pública consultada não apresenta uma rota de pesquisa processual.