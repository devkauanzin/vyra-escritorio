# VYRA

Central digital da VYRA: um escritório virtual 3D de onde se organizam projetos, tarefas e aprovações da equipe de dez agentes.

## Rodar

```
npm install
npm run dev        # desenvolvimento
npm run build      # versão final em dist/
npm run preview    # abre a versão final em http://localhost:4173
npm test           # regras de negócio
npm run verificar  # percorre o aplicativo em iPhone, iPad, computador e ultrawide (com o preview aberto e o Playwright instalado)
```

`dist/` é um site estático: funciona em qualquer hospedagem com HTTPS. O HTTPS é obrigatório para instalar no iPhone.

## Publicação

A Vercel publica cada mudança da versão principal, com HTTPS, conforme `vercel.json`. O GitHub só testa o projeto (`.github/workflows/testar.yml`).

## O que funciona

- Escritório 3D com cinco setores e dez agentes. Tocar abre o setor ou o perfil.
- Início com os números reais: agentes, trabalho em andamento, projetos, tarefas e aprovações.
- Tarefas com responsável, prioridade, andamento, entregas e histórico.
- Projetos com cliente, briefing, equipe, tarefas e entregáveis.
- Aprovação obrigatória para publicar, contratar, gastar, enviar mensagens para fora e fazer algo irreversível.
- Histórico de cada mudança, com cópia de segurança para baixar e restaurar.
- Aplicativo instalável, que abre sem internet depois da primeira visita.

## O que ainda não existe

Nenhum agente está ligado a um modelo de IA: quem executa e registra o trabalho é a pessoa. Não há login, servidor nem integração externa. Os dados ficam só no aparelho.

## Onde mexer

| Assunto | Arquivo |
|---|---|
| Agentes, setores e textos | `src/dominio/agentes.ts` |
| Regras de tarefas, projetos e aprovações | `src/dominio/operacao.ts` |
| Quem pode fazer o quê | `src/dominio/acesso.ts` |
| Ligar um modelo de IA | `src/servicos/ia.ts` |
| Ligar um serviço externo | `src/integracoes/portao.ts` |
| Interface e estilo | `src/interface/` |
| Câmera, toque e destaque | `src/cena/escritorio.ts` |
| Planta, móveis e pessoas em 3D | `estudio3d/planta.py` |

As decisões e a arquitetura dos agentes estão em `docs/ARQUITETURA.md`. Para refazer o modelo 3D, veja `estudio3d/README.md`.
