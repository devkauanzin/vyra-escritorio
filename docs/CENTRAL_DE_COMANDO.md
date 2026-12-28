# Central de Comando, MANAGER e memória

## Estado atual

O fluxo, a gravação, a retomada, os limites e a tela são reais e testados. **A IA é simulada**: escolhe um roteiro por palavras e devolve textos que dizem que nada foi feito. Todo pedido grava `simulado` e `provedor`, e a tela mostra isso em cada pedido e em cada resultado.

## Caminho de um pedido

```
recebido ─► entende ─► plano ─► executando ─► revisando ─► entregue
     ▲         │                 │   ▲  ▲          │
     └ resposta┘ pergunta        │   │  └ corrige ─┘ (uma vez)
                                 ▼   │
                         aprovação (o seu sim)
   pausado: um teto acabou   falha: um passo não deu certo   cancelado: você parou
```

- O plano tem até 12 passos, com dependências. São recusados agente desconhecido, dependência que não existe e ciclo.
- Até três passos independentes andam juntos.
- Falha passageira ou resposta fora do formato tenta até três vezes. Depois disso, param só os passos que dependiam daquele. "Continuar" refaz só o que falhou.
- Passo com ação externa espera uma pessoa. O sim libera só a preparação: nenhum código daqui publica, envia ou gasta.
- Quem executa segura uma trava de quatro minutos, renovada a cada gravação. Se o servidor cair, a próxima abertura do pedido continua do último ponto gravado. Duas telas não duplicam o trabalho.
- A execução acontece enquanto alguém acompanha o pedido, em chamadas de até cinco minutos. Com a tela fechada, ela vai até o fim da chamada atual e continua quando o pedido for aberto.

## Prospecção

Os dois agentes comerciais não mudaram. Num pedido, o passo deles só lê os números já registrados e aparece como "Dados do escritório, sem IA". Não pesquisa, não altera lead e não passa nome nem contato para os outros agentes.

## Do plano para o escritório

"Criar tarefas a partir do plano" cria tarefas pendentes, uma vez só, para uma pessoa executar. O texto da simulação não vai junto, e os passos comerciais ficam de fora.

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

Um pedido gasta de 6 a 12 gravações: cabem cerca de 30 por mês no plano gratuito.

## Ligar uma IA real

1. Escolher o provedor, criar a conta e a chave. É a única parte com custo.
2. Instalar a biblioteca oficial e escrever uma função `Chamada` (`servidor/ia/modelo.ts`): recebe instrução, mensagem e formato; devolve texto e consumo. Limite por minuto e queda de rede viram `FalhaPassageira`.
3. Em `servidor/ia/provedor.ts`, devolver `criarDeModelo('nome', custoMaximo, chamada)` para aquele provedor.
4. Configurar na Vercel, só no servidor:

| Variável | Uso |
|---|---|
| `VYRA_IA_PROVEDOR` | Vazia é simulação. Um nome não instalado desliga o MANAGER, sem simular calado |
| `VYRA_IA_TETO_PEDIDO`, `_DIA`, `_MES` | Dólares. Padrão: 0,50, 1 e 5 |
| Chave e modelos do provedor | Lidas pela função do passo 2 |

O maior custo possível de cada passo é reservado antes da chamada. Se não couber no teto, o pedido pausa sem gastar. Uma queda conta como gasto cheio.

Instruções, formatos, conferência das respostas, tentativas, tetos e tela já estão prontos e não mudam. A qualidade das respostas só pode ser avaliada com o modelo ligado.
