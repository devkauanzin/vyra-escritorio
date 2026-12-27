# VYRA

Central digital da VYRA: um escritório virtual 3D onde cada departamento e cada pessoa representa um agente.

## Rodar

```
npm install
npm run dev        # desenvolvimento
npm run build      # versão final em dist/
npm run preview    # abre a versão final em http://localhost:4173
npm test           # regras de negócio
npm run verificar  # percorre o aplicativo em iPhone e computador (com o preview aberto)
```

`dist/` é um site estático: funciona em qualquer hospedagem com HTTPS. O HTTPS é obrigatório para instalar no iPhone.

## Publicação

Cada mudança na versão principal é testada e publicada no GitHub Pages por `.github/workflows/publicar.yml`. É preciso ligar uma vez: Settings, Pages, Source, GitHub Actions.

Endereço: https://devkauanzin.github.io/vyra-escritorio/

## O que existe nesta etapa

- Escritório 3D com cinco departamentos e onze pessoas.
- Tocar em uma área abre o departamento. Tocar em uma pessoa mostra função, estado e atividade.
- Pedidos ao gerente-geral, encaminhados por palavras-chave e guardados no aparelho.
- Modo Demonstração, identificado na tela e desligável.
- Aplicativo instalável, que abre sem internet depois da primeira visita.

## O que ainda não existe

Nenhum agente de IA está conectado. Os pedidos não são executados. Não há login, servidor, envio de mensagens nem integração externa.

## Onde mexer

| Assunto | Arquivo |
|---|---|
| Departamentos, pessoas e textos | `src/dominio/equipe.ts` |
| Regra de encaminhamento | `src/dominio/encaminhar.ts` |
| Atividades de exemplo | `src/dominio/demonstracao.ts` |
| Interface e estilo | `src/interface/` |
| Câmera, toque e destaque | `src/cena/escritorio.ts` |
| Planta, móveis e pessoas em 3D | `estudio3d/planta.py` |

As decisões e a arquitetura dos agentes estão em `docs/ARQUITETURA.md`. Para refazer o modelo 3D, veja `estudio3d/README.md`.
