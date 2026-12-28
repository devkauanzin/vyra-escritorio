# Arquitetura e decisões

## Visão geral

```
interface (painel) ─┐                         ┌─ src/servicos/ia          contrato de IA (nenhuma conectada)
                    ├─ armazem ── operacao ◄──┤─ src/servicos/orquestrador leva tarefas aos agentes
escritório 3D ◄─────┘  (guarda)   (regras)    └─ src/integracoes/portao   única saída para fora
```

Toda mudança é um **comando** aplicado por uma função pura, `aplicar(estado, comando, ator, contexto)`, em `src/dominio/operacao.ts`. Ela confere permissão e regra, devolve o novo estado e grava o registro de auditoria na mesma operação. A mesma função roda no navegador e no servidor.

| Pasta | Responsabilidade |
|---|---|
| `src/dominio/agentes.ts` | Os doze agentes, setores, status e disponibilidade |
| `src/dominio/tarefas.ts`, `projetos.ts`, `aprovacoes.ts` | Tipos e regras de cada central |
| `src/dominio/auditoria.ts` | Formato do histórico, que só cresce |
| `src/dominio/acesso.ts` | Quem pode executar cada comando |
| `src/dominio/operacao.ts` | Aplica comandos e calcula os números do início |
| `src/dominio/comercial.ts`, `operacao-comercial.ts` | Leads, oportunidades, abordagens, conversas e entregas |
| `src/dominio/pedidos.ts`, `memoria.ts` | Pedidos ao MANAGER e memória. Ver `docs/CENTRAL_DE_COMANDO.md` |
| `src/dominio/rotina.ts`, `src/servicos/rotina-diaria.ts` | Regras da pesquisa diária. Ver `docs/ROTINA_DIARIA.md` |
| `src/armazenamento/` | Guarda no aparelho, valida, sincroniza abas, copia e restaura |
| `src/servicos/` | Contrato de IA e orquestrador |
| `src/integracoes/` | Portão das ações externas |
| `src/cena/` | Escritório 3D. `lugares.ts` liga cada pessoa do modelo a um agente |
| `src/interface/` | Painel, páginas e endereços |

## O que é verdade na tela

- `CONEXOES`, em `src/servicos/ia.ts`, está vazio. Por isso todo agente aparece como "Não conectada" e "Indisponível", e no 3D as pessoas não digitam.
- O status de um agente só muda pelo comando `statusAgente`, permitido apenas ao executor. A tela não consegue marcar um agente como trabalhando.
- Tarefas concluídas pela pessoa ficam registradas como feitas por ela, não pelo agente.
- O orquestrador do aparelho (`src/servicos/orquestrador.ts`) foi testado só com um provedor falso. A Central de Comando usa outro, no servidor, hoje com IA simulada.
- Simulação nunca vira tarefa concluída, entrega nem status de agente. Ela fica só no pedido, marcada. As tarefas de um plano nascem pendentes, pelo comando `distribuirPlano`, que só o servidor pode dar.

## Agentes

Status: `IDLE`, `WORKING`, `WAITING_APPROVAL`, `COMPLETED`, `ERROR`. A conexão com a IA é uma informação separada: sem ela, a disponibilidade é sempre "Indisponível".

| Setor | Agentes | Lugar no 3D |
|---|---|---|
| Direção | MANAGER | Sala de vidro |
| Estratégia | STRATEGIST, RESEARCH | Antiga Prospecção |
| Criação | CREATIVE, COPYWRITER, SEO | Antigo Marketing |
| Engenharia | FRONTEND, BACKEND | Antigo Desenvolvimento, ilha da esquerda |
| Operações | QA, OPS | Antigo Studio Barber |
| Comercial VYRA | VYRA PROSPECT | Ilha ao lado da Engenharia, lugar do fundo |
| Comercial VYRA Studio | VYRA STUDIO PROSPECT | Mesma ilha, lugar da frente |

Os dois novos usam lugares que já existiam. Nenhum móvel foi criado, retirado ou trocado de lugar.

## Comercial

- Cada lead pertence a um agente e não muda de lista. Um agente comercial não lê nem altera a lista do outro. O MANAGER lê as duas, em separado.
- Todo lead exige origem e fonte. O que não foi encontrado fica em branco.
- O que um agente registrar entra como "Não conferido" até uma pessoa confirmar.
- Uma abordagem é um texto, não um envio. Ela gera um pedido de aprovação. Aprovada, a pessoa copia, envia pelo próprio aplicativo e marca. Mudar o contato ou descartar o lead derruba a aprovação.
- A conversa junta mensagens, missões, entregas e pesquisas. Sem IA, o agente não responde, e a tela diz isso.
- A entrega conta os leads ligados à missão. A pessoa não digita os números.
- Hoje quem consolida é a pessoa. O MANAGER já tem permissão para quando houver IA.

## Tarefas e aprovações

```
pendente ─► andamento ─► concluída        (concluída e cancelada podem ser reabertas)
    ▲           └─► com erro ─► pendente
    └── aprovação (só sai com decisão da pessoa; recusar cancela a tarefa)
```

- Tarefa com ação sensível (publicar, contratar, gastar, mensagem externa, irreversível) já nasce esperando aprovação.
- A aprovação vale para aquele conteúdo e uma única vez. Mudar título ou descrição, ou reabrir, pede outra.
- Só um ator humano decide. Agentes, MANAGER e sistema são recusados pela regra de acesso.
- `executarExterna` gasta a autorização **antes** de agir. Se a ação falhar, é preciso aprovar de novo: melhor repetir a pergunta do que gastar ou publicar duas vezes.

## Como o MANAGER vai orquestrar

1. A solicitação é uma tarefa do MANAGER.
2. `ProvedorIA.planejar` devolve uma proposta de tarefas. `conferirPlano` só aceita agentes, prioridades e ações conhecidos, até 20 itens.
3. As tarefas nascem ligadas à solicitação (`origem`), e as sensíveis já esperam a pessoa.
4. `Orquestrador.executar` roda uma tarefa de um agente conectado e grava entrega, pedido de aprovação ou erro.

Isso vale para uma tarefa isolada, no aparelho, e nada está ligado a ele. A fila, a retomada depois de uma aprovação e a consolidação final ficam no servidor, na Central de Comando: `docs/CENTRAL_DE_COMANDO.md`.

## Dados

Com internet, ficam no servidor, com uma cópia em `vyra:nuvem:v1`. Sem ela, ficam no `localStorage`, em `vyra:operacao:v2`, que o servidor nunca altera. Os dados da versão 1 são convertidos na primeira abertura, e a chave antiga fica intacta. Se a versão anterior voltar ao ar, ela reabre os dados antigos, sem o que foi feito depois. Antes de cada comando o armazém relê o disco, então duas abas não se sobrescrevem. Dados ilegíveis são separados em outra chave, nunca apagados. Os pedidos da versão anterior viram solicitações do MANAGER, e a chave antiga é mantida.

## Segurança

- Nenhuma chave de API no código. `ProvedorIA` deve chamar o servidor da VYRA, que guarda a chave.
- Nenhum comando livre: integrações são uma lista fechada por tipo de ação.
- A política de conteúdo do `vercel.json` só permite falar com o próprio endereço.
- **Acesso:** não há login, por decisão do dono. Um link pessoal autoriza cada aparelho, e o servidor confere a sessão em toda porta. Ver `docs/ACESSO.md`.

## Servidor

Funções da Vercel em `api/`, que só apontam para `servidor/`. O build junta tudo em `servidor/pronto/servidor.mjs`. O servidor usa a mesma função `aplicar` da tela: as regras existem num lugar só.

| Porta | O que faz |
|---|---|
| `estado` | Lê e recebe comandos do aparelho |
| `pesquisar` | Pesquisa pedida pela pessoa |
| `chave` | Troca o link pessoal por uma sessão, lista e remove aparelhos |
| `manager` | Pedidos ao MANAGER e execução |
| `memoria` | Memória permanente e biblioteca de arquivos |
| `rotina-vyra`, `rotina-studio` | Chamadas pelo relógio, com segredo |

O aparelho aplica o comando na hora e o põe numa fila (`src/interface/nuvem.ts`). Sem internet, a fila espera. Detalhes em `docs/ROTINA_DIARIA.md`.

## Decisões

| Decisão | Motivo |
|---|---|
| Demonstração removida | Atividades de exemplo confundiriam com agentes reais. |
| Setores no lugar dos antigos departamentos | A equipe oficial mudou. O modelo 3D continua o mesmo, só os nomes são trocados. |
| Nenhuma dependência nova | React, Three.js e o navegador bastam. |
| Sem verde-limão | Não faz parte da identidade aprovada, que é preta e branca. |
| Luz calculada no Blender e gravada em textura | Sombra e luz indireta realistas sem custo no celular. |
| Three.js direto, sem motor pronto | Menos peso e controle do consumo no iPhone. |
| Pessoas do MakeHuman | Corpos humanos realistas com licença CC0. |
| Movimento calculado pelo estado do agente | Quem trabalha digita; quem espera para e olha em volta. Não exige arquivos de animação. |
| Preto e branco fora da área selecionada | Destaca o departamento usando a própria identidade da marca. |
| Estados por forma, não por cor | Respeita a marca e funciona para quem não distingue cores. |
| Lista ao lado do 3D | Tudo que o 3D faz também funciona por teclado e leitor de tela. |
| Pessoas identificadas por função | Não inventamos nomes. |

## Planta

Segue a imagem de referência: mesas abertas à esquerda, copa ao fundo, sala de vidro à direita, recepção, estar e balcão de café. A Direção ocupa a sala de vidro. Os outros seis setores ocupam as ilhas de mesas. A marca VYRA está na parede principal e na recepção.

## Limitações

1. **Modelos de IA não são gratuitos em escala.** Há cotas gratuitas, pequenas e sujeitas a mudança. No nível gratuito da API do Gemini, o Google declara usar entradas e saídas para melhorar produtos: não serve para dados de clientes.
2. **O iPhone não executa agentes em segundo plano.** A execução contínua precisa de servidor.
3. **A luz é fixa.** Mudar móveis ou horário exige recalcular o modelo.
4. **O 3D é uma maquete realista, não uma fotografia.** De muito perto, rostos e roupas são simples.
5. **O plano gratuito limita as gravações.** São 2.000 por mês, divididas em `servidor/cofre.ts` e `servidor/guarda.ts`. Cada parte para antes da sua cota, e a pesquisa diária tem folga própria.

## Decisões que dependem de você

- Qual modelo de IA usar e o limite de gasto, inclusive zero.
