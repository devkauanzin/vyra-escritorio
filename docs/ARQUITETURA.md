# Arquitetura e decisões

## Visão geral

```
Você ── aplicativo (PWA) ── eventos ── Central de estados ── escritório 3D e painel
                                              ▲
                          hoje: demonstração  │  próxima fase: servidor dos agentes
```

O aplicativo nunca decide o que um agente está fazendo. Ele mostra os eventos que recebe. Por isso, ligar agentes reais é trocar a fonte de eventos (`Fonte`, em `src/dominio/tipos.ts`), sem refazer a tela.

## Decisões

| Decisão | Motivo |
|---|---|
| Luz calculada no Blender e gravada em textura | Sombra e luz indireta realistas sem custo no celular. |
| Three.js direto, sem motor pronto | Menos peso e controle do consumo no iPhone. |
| Pessoas do MakeHuman | Corpos humanos realistas com licença CC0. |
| Movimento calculado pelo estado do agente | Quem trabalha digita; quem espera para e olha em volta. Não exige arquivos de animação. |
| Preto e branco fora da área selecionada | Destaca o departamento usando a própria identidade da marca. |
| Estados por forma, não por cor | Respeita a marca e funciona para quem não distingue cores. |
| Lista ao lado do 3D | Tudo que o 3D faz também funciona por teclado e leitor de tela. |
| Pessoas identificadas por função | Não inventamos nomes. |
| Demonstração sem resultados | As atividades de exemplo nunca citam clientes, vendas ou números. |

## Planta

Segue a imagem de referência: mesas abertas à esquerda, copa ao fundo, sala de vidro à direita, recepção, estar e balcão de café. A Diretoria ocupa a sala de vidro. Desenvolvimento, Marketing e as duas prospecções ocupam as ilhas de mesas. A marca VYRA está na parede principal e na recepção.

## Limitações

1. **Modelos de IA não são gratuitos em escala.** Há cotas gratuitas, pequenas e sujeitas a mudança. No nível gratuito da API do Gemini, o Google declara usar entradas e saídas para melhorar produtos: não serve para dados de clientes.
2. **O iPhone não executa agentes em segundo plano.** A execução contínua precisa de servidor.
3. **A luz é fixa.** Mudar móveis ou horário exige recalcular o modelo.
4. **O 3D é uma maquete realista, não uma fotografia.** De muito perto, rostos e roupas são simples.
5. **Pedidos ficam só no aparelho.** Limpar os dados do Safari apaga os pedidos.
6. **Encaminhamento por palavras-chave** é provisório. Sem resposta clara, o aplicativo pergunta.

## Próxima fase: agentes contínuos

Proposta: Cloudflare Workers com Durable Objects.

- Um objeto por agente, com memória própria (SQLite) e alarme para acordar sozinho.
- Um objeto para a central, que recebe pedidos e transmite eventos ao aplicativo por WebSocket.
- O gerente-geral cria as tarefas; os departamentos executam e devolvem eventos.
- Toda ação externa (enviar mensagem, publicar, gastar) entra em `aguardando` até você aprovar.
- Limite diário de chamadas de IA por agente, para nunca gerar despesa sem querer.

O plano gratuito inclui Durable Objects com SQLite e limites diários; ao passar do limite, a operação falha em vez de cobrar. Confirme os valores vigentes antes de contratar: https://developers.cloudflare.com/durable-objects/platform/pricing

Alternativas descartadas por enquanto: Supabase gratuito (pausa após uma semana sem atividade) e computador próprio (precisa ficar ligado).

### Contrato de eventos

```ts
{ tipo: 'estado', em, agente, estado, atividade? }
{ tipo: 'mensagem', em, de, para, texto }
```

Estados: `desconectado`, `livre`, `na-fila`, `trabalhando`, `aguardando`, `bloqueado`.

## Decisões que dependem de você

- Onde publicar o aplicativo.
- Criar ou não uma conta gratuita na Cloudflare para os agentes.
- Qual modelo de IA usar e o limite de gasto, inclusive zero.
