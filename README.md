# VYRA

Central digital da VYRA: um escritório virtual 3D de onde se organizam projetos, tarefas e aprovações da equipe de doze agentes.

## Rodar

```
npm install
npm run dev        # desenvolvimento
npm run build      # versão final em dist/
npm run preview    # abre a versão final em http://localhost:4173
npm test           # regras de negócio, acesso, MANAGER e memória
node testes/servidor.mjs 4174  # versão final com servidor de teste, dados inventados e IA simulada
npm run verificar  # percorre o aplicativo em iPhone, iPad, computador e ultrawide (com o preview aberto e o Playwright instalado)
```

`dist/` é um site estático: funciona em qualquer hospedagem com HTTPS. O HTTPS é obrigatório para instalar no iPhone.

## Publicação

A Vercel publica cada mudança da versão principal, com HTTPS, conforme `vercel.json`. O GitHub só testa o projeto (`.github/workflows/testar.yml`).

## O que funciona

- Escritório 3D com sete setores e doze agentes. Tocar abre o setor ou o perfil.
- Início com os números reais: agentes, trabalho em andamento, projetos, tarefas e aprovações.
- Tarefas com responsável, prioridade, andamento, entregas e histórico.
- Projetos com cliente, briefing, equipe, tarefas e entregáveis.
- Aprovação obrigatória para publicar, contratar, gastar, enviar mensagens para fora e fazer algo irreversível.
- Central de Conversas e Caixa de Entregas dos dois agentes comerciais.
- Leads com origem obrigatória, oportunidades e abordagens, em listas separadas por agente.
- Central de Comando: pedido ao MANAGER, plano com equipe, prioridades e dependências, edição, aprovação e criação das tarefas. Sem IA ligada, o plano sai de regras fixas, e a tela diz isso.
- Memória permanente e biblioteca de arquivos, separadas por cliente e projeto.
- Acesso por link pessoal, com lista de aparelhos e remoção.
- Histórico de cada mudança, com cópia de segurança para baixar e restaurar.
- Aplicativo instalável, que abre sem internet depois da primeira visita.

## O que ainda não existe

Nenhum agente está ligado a um modelo de IA: a Central de Comando planeja por regras fixas, cria tarefas depois da aprovação e não produz trabalho. A pesquisa de leads é real e segue regras fixas (`docs/ROTINA_DIARIA.md`); no resto, quem executa e registra o trabalho é a pessoa. Nada é enviado para fora: mensagens dependem do seu sim e do seu envio.

## Onde mexer

| Assunto | Arquivo |
|---|---|
| Agentes, setores e textos | `src/dominio/agentes.ts` |
| Regras de tarefas, projetos e aprovações | `src/dominio/operacao.ts` |
| Quem pode fazer o quê | `src/dominio/acesso.ts` |
| Leads, conversas e entregas | `src/dominio/operacao-comercial.ts` |
| Pesquisa diária | `src/servicos/rotina-diaria.ts` |
| Ligar um modelo de IA | `servidor/ia/provedor.ts` |
| Acesso e aparelhos | `servidor/porteiro.ts`, `docs/ACESSO.md` |
| MANAGER e memória | `servidor/manager.ts`, `servidor/memoria.ts`, `docs/CENTRAL_DE_COMANDO.md` |
| Ligar um serviço externo | `src/integracoes/portao.ts` |
| Interface e estilo | `src/interface/` |
| Câmera, toque e destaque | `src/cena/escritorio.ts` |
| Planta, móveis e pessoas em 3D | `estudio3d/planta.py` |

As decisões e a arquitetura dos agentes estão em `docs/ARQUITETURA.md`. Para refazer o modelo 3D, veja `estudio3d/README.md`.
