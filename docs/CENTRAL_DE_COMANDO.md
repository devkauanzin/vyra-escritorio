# Central de Comando, MANAGER e memória

## Estado atual

O MANAGER recebe o pedido, monta o plano, espera a aprovação e cria as tarefas dentro da solicitação. Isso é real, gravado e testado.

**Nenhuma IA está ligada.** Hoje o plano sai de regras fixas (`servidor/ia/regras.ts`), que reconhecem palavras e não entendem a frase. A ligação com um modelo está pronta e desligada (`servidor/ia/anthropic.ts`): foi testada com respostas inventadas, nunca com uma chamada de verdade.

## Caminho de um pedido

```
recebido ─► entende ─► plano ─► distribuindo ─► distribuido ─► executando ─► revisando ─► entregue
     ▲         │        │  ▲       (tarefas criadas)   │ só se você pedir
     └ resposta┘ pergunta  └ editar, ou pedir outro
   pausado: um teto acabou   falha: um passo não deu certo   cancelado: você parou
```

- Nada é criado antes da aprovação. Ela vale para a versão do plano que está na tela: se ele mudou em outro aparelho, é recusada.
- Cada tarefa tem um número fixo, que vem do plano. Aprovar duas vezes, em duas telas ou depois de uma queda cria só o que falta, sem mexer no que você já mudou.
- Uma solicitação antiga também pode ganhar plano. Cada solicitação tem um só, e o MANAGER recebe a lista do que já foi criado nela.
- "Simular a execução" percorre os passos sem fazer nada, e não muda as tarefas.
- O plano tem até 12 passos, com dependências. A mesma conferência vale para o plano da IA, o das regras e a sua edição: são recusados agente desconhecido, prioridade ou ação desconhecida, dependência que não existe e ciclo.
- Até três passos independentes andam juntos.
- Falha passageira ou resposta fora do formato tenta até três vezes. Depois disso, param só os passos que dependiam daquele. "Continuar" refaz só o que falhou.
- Passo com ação externa espera uma pessoa. O sim libera só a preparação: nenhum código daqui publica, envia ou gasta.
- Quem executa segura uma trava de quatro minutos, renovada a cada gravação. Se o servidor cair, a próxima abertura do pedido continua do último ponto gravado. Duas telas não duplicam o trabalho.
- A execução acontece enquanto alguém acompanha o pedido, em chamadas de até cinco minutos. Com a tela fechada, ela vai até o fim da chamada atual e continua quando o pedido for aberto.

## Prospecção

Os dois agentes comerciais não mudaram. Num pedido, o passo deles só lê os números já registrados e aparece como "Dados do escritório, sem IA". Não pesquisa, não altera lead e não passa nome nem contato para os outros agentes.

## O que cada etiqueta quer dizer

| Etiqueta | Quando aparece |
|---|---|
| Planejamento gerado por IA / por regras fixas, sem IA | O plano existe, e nenhuma tarefa foi criada |
| Tarefa criada | Está no escritório, pendente |
| Tarefa em execução | Alguém começou a tarefa |
| Execução simulada | O passo foi percorrido sem IA. Nada foi feito |
| Execução real | Uma IA escreveu a entrega do passo |
| Entrega concluída | A tarefa foi concluída com uma entrega registrada |

A regra está em `estagioDo` (`src/dominio/pedidos.ts`).

## Ferramentas reais

`src/servicos/ferramentas.ts` define o encaixe para publicar, enviar ou gerar arquivos: agentes permitidos, aprovação obrigatória para ação externa e uma prova do que foi feito. A lista está vazia, e nenhum código a usa ainda.

## Memória

| Camada | Entra em qual pedido |
|---|---|
| VYRA | Todos |
| Clientes | Só os daquele cliente |
| Projetos | Só os daquele projeto |
| Modelos | Os que combinam, gerais ou do mesmo cliente |
| Decisões | Nenhum. É registro para consulta, e não se edita |

A escolha é por regra fixa, em `relevantes` (`src/dominio/memoria.ts`), com até 24 mil caracteres por pedido. O pedido grava qual versão de cada item foi usada. O MANAGER só sugere: nada vale antes do seu sim. Editar guarda as dez versões anteriores. O histórico de pedidos também é permanente, um arquivo por mês.

`servidor/memoria-inicial.ts` traz as regras já definidas da VYRA. O repositório é público: cliente nunca entra ali.

## Onde fica guardado

Arquivos novos, no mesmo Vercel Blob privado. Os três das bases atuais não mudam de formato, e não há migração.

| Arquivo | Conteúdo | Gravações por mês |
|---|---|---|
| `acesso.json` | Aparelhos | 50 |
| `manager-AAAA-MM.json` | Pedidos do mês | 300 |
| `memoria.json`, `arquivo-*.json` | Memória e biblioteca, até 2,5 MB por arquivo | 100 |
| Bases atuais | Leads, tarefas, conversas | 1.000 para a pessoa, 1.400 com a rotina |

Um plano aprovado gasta 6 gravações: cabem cerca de 50 por mês no plano gratuito. Editar, refazer e simular gastam mais.

## Ligar uma IA real

É a única parte que pode ter custo. Nada no código precisa mudar. Na Vercel, só no servidor, e depois uma nova publicação:

| Variável | Uso |
|---|---|
| `VYRA_IA_PROVEDOR` | `anthropic` (direto) ou `vercel` (AI Gateway). Vazia: regras fixas |
| `VYRA_IA_CHAVE` | A chave daquele provedor. Só este nome é lido: uma chave deixada no servidor para outra coisa nunca é usada |
| `VYRA_IA_MODELO` | Opcional. O padrão é o modelo econômico |
| `VYRA_IA_MODELO_AVANCADO` | Opcional. Só planeja pedidos que a IA marcar como complexos |
| `VYRA_IA_TETO_PEDIDO`, `_DIA`, `_MES` | Dólares. Padrão: 0,50, 1 e 5 |

- Os preços ficam em `servidor/ia/anthropic.ts`. Modelo sem preço cadastrado não liga, porque sem preço não há controle de gasto.
- Configuração incompleta desliga o MANAGER e mostra o motivo, em vez de voltar às regras calado.
- O maior custo possível é reservado antes de cada chamada. Se não couber no teto, o pedido pausa sem gastar. Chamada sem resposta a tempo conta pelo máximo.
- Limite por minuto e queda são repetidos até três vezes. Chave recusada, falta de saldo, recusa do modelo e resposta cortada param na primeira.
- O teto daqui é a segunda trava. A primeira é o limite mensal na conta do provedor.
- Outro provedor: uma função `Chamada` (`servidor/ia/modelo.ts`) e uma entrada em `servidor/ia/provedor.ts`. O MANAGER não muda.

Com a IA ligada, "Pedir à IA que escreva as entregas" gera textos para revisão. Ela não publica, não envia e não cria arquivo. A qualidade dos planos só pode ser avaliada com o modelo ligado.
