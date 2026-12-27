# Estúdio 3D

Gera o escritório por código no Blender e grava a luz. Só é necessário para mudar a planta, os móveis ou as pessoas.

```
uv venv --python 3.13 .venv && uv pip install --python .venv/bin/python bpy==5.3.1 numpy scipy pillow contourpy
git clone --depth 1 https://github.com/makehumancommunity/mpfb2 /tmp/mpfb2
python vetorizar_simbolo.py                 # logomarca oficial em vetor
python texturas.py                          # madeira, concreto, tecido e cidade
python cena.py previa previa.png            # imagem rápida, menos de 1 minuto
python assar.py 1024 8 8                    # teste completo, cerca de 30 segundos
python assar.py 4096 40 160                 # versão final, cerca de 6 minutos
```

`MPFB_DATA` aponta para outra cópia dos dados do MakeHuman, se necessário.

| Arquivo | Conteúdo |
|---|---|
| `planta.py` | Medidas, móveis, telas, áreas clicáveis, caminhos e lugar de cada pessoa |
| `pecas.py` | Materiais e construtor de peças |
| `pessoas.py` | Corpo, roupa, cabelo e pose |
| `plantas.py` | Vegetação |
| `assar.py` | Cálculo da luz e exportação para `public/modelos` |

## Origem e licenças

- Corpos: MakeHuman/MPFB, dados em CC0. Uso comercial livre.
- Roupas, cabelos, móveis, plantas e texturas: feitos por código neste diretório.
- Símbolo: vetorizado do arquivo oficial enviado, `marca/simbolo-oficial.png`. Lettering: vetor oficial já existente.
- Fonte: Mona Sans, SIL OFL 1.1.
