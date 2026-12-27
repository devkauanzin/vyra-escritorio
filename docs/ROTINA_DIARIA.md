# Pesquisa diária dos agentes comerciais

**Situação: não está ativa.** As regras estão prontas e testadas. O servidor, a busca e a IA não existem ainda. Nada abaixo foi contratado, criado ou configurado.

## Por que precisa de servidor

O aplicativo é um site estático e guarda tudo no aparelho. Com ele fechado, nada roda. Para funcionar às 8h com o iPhone desligado faltam cinco peças:

| Peça | Para quê |
|---|---|
| Relógio | Acordar todo dia |
| Execução | Rodar a pesquisa fora do aparelho |
| Banco | Guardar leads e relatórios num lugar só |
| Busca e IA | Encontrar, ler e analisar os negócios |
| Login | Hoje qualquer pessoa abre o site. Com dados reais no servidor, só você pode entrar |

## Proposta: um serviço só, gratuito

Cloudflare, com um objeto durável (Durable Object) por operação, mais a Tavily para busca.

```
Cron 10:00 a 12:45 UTC, a cada 15 min  (7:00 a 9:45 em São Paulo)
   └─► Central (Durable Object com SQLite)  ◄── aplicativo, com login
         ├─ iniciarRotina      trava: uma execução por agente e dia
         ├─ Pesquisador        Tavily busca e lê; Workers AI analisa
         ├─ conferirAchados    recusa o que não está na página de origem
         ├─ concluirRotina     grava leads e relatório de uma vez
         └─ Avisador           notificação no iPhone
```

O começo é às 7h para o relatório estar pronto até as 8h: começar às 8h e entregar às 8h não é possível ao mesmo tempo. As chamadas seguintes só servem para tentar de novo o que falhou.

### Alternativas avaliadas

Limites conferidos em 27/12/2026 pela busca nas documentações oficiais. Confirme na página antes de criar a conta.

| Opção | A favor | Contra |
|---|---|---|
| **Cloudflare** | Relógio, execução, banco e IA juntos. Limite gratuito estourado dá erro, não cobrança. Durable Object: até 30 s de processamento e 15 min por alarme. Banco: 5 GB no total. Workers AI: 10.000 neurons por dia | Worker comum só tem 10 ms de processamento e 50 chamadas externas por execução: por isso o Durable Object. Alguns modelos exigem plano pago. Horário do cron em UTC |
| Vercel (projeto atual) | Já existe. Cron diário no plano gratuito | O plano gratuito é para uso pessoal, e prospectar clientes é uso comercial. Banco seria outro serviço |
| Supabase | Banco, login e funções no mesmo lugar | Projeto gratuito pausa após uma semana sem atividade. Função para em 150 s. Não tem busca nem IA |
| GitHub Actions | Aceita fuso `America/Sao_Paulo`. Já é usado para testes | Pode atrasar ou perder execuções. Desliga após 60 dias sem atividade em repositório público. Não guarda dados, e o repositório é público: leads não podem ir para lá |
| Tarefas agendadas do Claude | IA forte, sem chave de API, na nuvem | Gasta o limite da sua assinatura. Roda sem pedir confirmação. Ainda precisa de um banco para guardar os leads |

| Busca | Gratuito | Observação |
|---|---|---|
| **Tavily** | 1.000 créditos por mês, sem cartão | Dá 16 buscas simples por agente por dia |
| Brave | US$ 5 em crédito por mês | Exige cartão |
| Google Places | 1.000 consultas por mês na faixa com contato | Exige cartão e tem regras para guardar os dados |
| Gemini com busca do Google | Não disponível no gratuito para os modelos novos | No gratuito, o Google usa o conteúdo para melhorar produtos |
| OpenStreetMap | Sem chave | O servidor público pede que uso comercial tenha servidor próprio. Cobertura de barbearias não verificada |

A qualidade da análise com os modelos gratuitos **não foi medida**. O primeiro passo depois da autorização é um teste com 10 negócios de cada agente, conferidos por você, antes de ligar o relógio.

## Como cada exigência é atendida

| Exigência | Onde | Estado |
|---|---|---|
| Dia e hora em São Paulo | `agoraNoBrasil`, em `src/dominio/rotina.ts` | Pronto |
| Não rodar duas vezes | `impedimento`: uma execução por agente e dia, com trava de 15 minutos | Pronto. No servidor, também índice único no banco |
| Recuperar falhas | Até 3 tentativas por dia. Execução presa é retomada depois da trava | Pronto |
| Falha visível | `falharRotina` grava o motivo e o relatório mostra o erro | Pronto |
| Não inventar contato | `conferirAchados`: telefone, site e Instagram só ficam se aparecem na página de origem | Pronto |
| Não repetir lead | `repetido`: telefone, site, Instagram, ou nome com cidade. Lead conhecido só é completado | Pronto |
| Dados não verificados | Lead da pesquisa entra como "Não conferido" até uma pessoa confirmar | Pronto |
| Operações separadas | Listas, execuções e falhas por agente. O resumo nunca soma as duas | Pronto |
| Envio com aprovação | A pessoa aprova, envia pelo próprio aplicativo e marca | Pronto |
| Rodar com o aplicativo fechado | Relógio e servidor | **Depende de configuração externa** |
| Pesquisar de verdade | `PESQUISADORES`, vazio | **Depende de configuração externa** |
| Avisar no iPhone | `AVISADORES`, vazio | **Depende de configuração externa** |

`conferirAchados` prova que a informação está na página, não que a página está certa. Por isso a conferência humana continua.

## Notificações

| Opção | Custo | Observação |
|---|---|---|
| **Web Push** | Gratuito, sem conta da Apple | iOS 16.4 ou mais novo, com a VYRA instalada na Tela de Início e a permissão dada num toque |
| E-mail | Depende do serviço | Mais uma conta e uma credencial |
| Telegram | Gratuito, pelo que conhecemos; não conferido hoje | Exige criar um robô e ter o aplicativo |

Recomendação: Web Push. O texto do aviso leva só os números, nunca dados de leads.

## Credenciais

- `TAVILY_API_KEY` e a chave do Web Push ficam como segredo no servidor. Nunca no código, no navegador ou no repositório, que é público.
- A Workers AI não usa chave: é ligada ao próprio servidor.
- Limite diário de buscas no código, abaixo da cota, para um erro não gastar o mês.
- Sem cartão cadastrado, não há como cobrar.

## Banco proposto (não executado)

SQLite do Durable Object. Um banco por operação: a separação deixa de depender só de regra no código.

```sql
create table leads       (id text primary key, situacao text not null, telefone text, dominio text, instagram text, chave_nome text not null, pesquisado_em integer not null, dados text not null);
create unique index leads_telefone  on leads(telefone)  where telefone  <> '';
create unique index leads_dominio   on leads(dominio)   where dominio   <> '';
create unique index leads_instagram on leads(instagram) where instagram <> '';
create unique index leads_nome      on leads(chave_nome);
create table execucoes   (id text primary key, dia text not null unique, situacao text not null, tentativas integer not null, inicio integer not null, fim integer, erro text, dados text not null);
create table mensagens   (id text primary key, em integer not null, dados text not null);
create table entregas    (id text primary key, tarefa text not null, em integer not null, dados text not null);
create table registros   (n integer primary key autoincrement, em integer not null, dados text not null);
create table assinaturas (endereco text primary key, chaves text not null);
```

Tarefas, projetos, aprovações e consolidações ficam numa central à parte.

### Migração do aparelho para o servidor

1. Baixar a cópia de segurança em Histórico.
2. Enviar a cópia, com login. O servidor usa a mesma `validar` do aplicativo e recusa cópia inválida.
3. Comparar as quantidades dos dois lados.
4. O aplicativo troca `Armazem` por uma versão que fala com o servidor. As telas não mudam: usam só `ler`, `assinar`, `escutar` e `executar`.
5. Os dados do aparelho ficam guardados até você confirmar.

## O que você precisa decidir

1. Criar uma conta gratuita na Cloudflare, sem cartão.
2. Criar uma conta gratuita na Tavily, sem cartão, e guardar a chave no servidor.
3. Cidades ou regiões de busca de cada agente.
4. Prazo para apagar leads descartados. Telefone de autônomo pode ser dado pessoal pela LGPD, e o aplicativo ainda não apaga leads.

## Ordem depois da autorização

1. Servidor e login, em ambiente de teste.
2. Migração dos dados.
3. Busca e IA, com o teste de 10 negócios por agente.
4. Relógio ligado, com uma semana de acompanhamento.
5. Notificações.
6. Publicação, só com o seu sim.
