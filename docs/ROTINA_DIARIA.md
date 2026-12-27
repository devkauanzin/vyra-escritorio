# Pesquisa diária dos agentes comerciais

## Resumo

| Agente | Região | Fonte | Base |
|---|---|---|---|
| VYRA PROSPECT | Todo o Brasil, até 3 cidades por dia, em rodízio pelos 27 estados | OpenStreetMap e o site público de cada empresa | `vyra-prospect.json` |
| VYRA STUDIO PROSPECT | Minas Gerais: Belo Horizonte, cidades próximas, resto do estado | Cadastro de CNPJ da Receita Federal (via Minha Receita), OpenStreetMap e sites | `vyra-studio-prospect.json` |

Até 10 leads por dia para cada um. Não há IA: a seleção e as mensagens seguem regras fixas, escritas em `servidor/pesquisa/regras.ts`. Uma frase só afirma o que foi visto na fonte.

## Horário

`vercel.json` agenda 7h00, 7h20 e 7h40 no horário de São Paulo, para o resultado estar pronto às 8h. No plano gratuito cada chamada pode atrasar até 15 minutos.

- A primeira que concluir encerra o dia. As outras não fazem nada.
- Se uma falhar, a próxima tenta de novo. São no máximo 3 tentativas por dia.
- Uma trava de 15 minutos impede duas execuções juntas.
- Uma execução que parou no meio aparece como "Interrompida", nunca como concluída.
- O relógio só funciona na versão publicada em produção.

## Banco

Vercel Blob privado, em São Paulo. Um arquivo por agente comercial e um para o resto do escritório (`central.json`). Cada rotina só abre a base do próprio agente.

- Cada gravação confere se alguém gravou antes. Se sim, refaz sobre os dados novos.
- Cada comando do aparelho tem uma chave: reenviar não repete.
- O plano gratuito dá 2.000 gravações por mês e bloqueia por 30 dias se passar. O servidor para em 1.500 para as telas e em 1.900 para a rotina.
- Versões de teste usam outra pasta, apagada a cada nova versão de teste.

## Variáveis na Vercel

| Nome | Para quê |
|---|---|
| `VYRA_SENHA` | Senha de entrada, com 12 caracteres ou mais. Trocar derruba todas as entradas |
| `CRON_SECRET` | Prova que a chamada veio do relógio. 16 caracteres ou mais |
| `BLOB_READ_WRITE_TOKEN` | Criada pela Vercel junto com o banco |

Sem elas, o aplicativo funciona só no aparelho, como antes.

## Fontes e limites

- **Minha Receita:** aberta e gratuita, sem cadastro. Uma busca por cidade por mês; o resto do mês usa a lista guardada. Só entram empresas limitadas: a fonte esconde os contatos de MEI e empresário individual, que são pessoas físicas. Sócios, CPF e e-mail do cadastro são descartados na leitura.
- **OpenStreetMap:** licença ODbL, com o crédito na tela. O servidor usado é o `overpass.private.coffee`. Às vezes está cheio: a rotina espera 11 segundos e tenta até 6 vezes.
- **Sites:** só a página inicial, uma visita, respeitando `robots.txt`. Endereços internos são bloqueados.
- Telefone que aparece em mais de uma empresa é descartado, porque costuma ser do contador.
- "Sem site no mapa" não prova que a empresa não tem site. Esses leads ficam em "A analisar".

## LGPD

Só contatos comerciais públicos, com a página de onde vieram. "Apagar os dados deste lead" remove tudo e deixa só o endereço da fonte, para o negócio não voltar. Nada é enviado: a pessoa aprova e envia.

## Testar

`npm test` roda tudo com rede e banco falsos. `node testes/servidor.mjs 4174` abre o aplicativo com um servidor de mentira.
