# Jogo de guerra por território (nome provisório)

Jogo de estratégia online, ao vivo, em pixel art. Ainda não há código do jogo: este repositório guarda a **ideia**, os **conceitos visuais** e as **peças de arte** já feitas.

## A ideia

Você entra numa partida com dezenas de civilizações espalhadas por um mapa de continentes e ilhas. Algumas são jogadores de verdade e o resto são bots. Cada um começa com uma região e um acampamento de madeira, e tem **35 minutos** para virar um império.

- **Economia simples:** o único recurso é o ouro. Território dá ouro; ouro compra tropa, navio, nível do forte, silo e torre de magia. Sem madeira, ferro, comida nem árvore de tecnologia.
- **Tropas automáticas, você é o general:** os exércitos marcham e lutam sozinhos. Você manda avançar, segurar, recuar ou cercar, e escolhe onde colocar reforço.
- **Várias frentes ao mesmo tempo:** nunca há uma guerra só. Enquanto você cerca um castelo, alguém desembarca na sua costa.
- **Forte que evolui:** acampamento → forte de madeira → fortaleza de pedra → castelo (no espírito de Clash of Clans e dos jogos de "upar o forte").
- **Mar:** navios transportam tropas, bloqueiam portos e permitem invasões.
- **Civilizações diferentes por região:** romanos, nórdicos, guerreiros do deserto, magos e outras.
- **Fim de jogo:** o **silo** lança uma **nuke** (o mapa inteiro é avisado, com contagem regressiva sobre o alvo) e a **torre de magia** invoca **dragões**. São caros: quem guarda ouro para eles passa a partida com menos tropa.
- **Vitória:** aos 35 minutos vence quem tiver mais território, ou antes, quem eliminar todos.

Inspirações: Civilization (território), RoWorld do Roblox (economia, bombas, navegação, invasões, civilizações bot) e Clash of Clans (forte por níveis).

## Conceitos (`conceitos/`)

| Arquivo | O que mostra |
|---|---|
| `01_batalha_terra.png` | Romanos contra nórdicos numa estrada, com o navio na praia |
| `02_invasao_naval.png` | Desembarque nórdico numa costa defendida |
| `03_fim_de_jogo.png` | Castelo nível 4 sob cerco, nuke caindo, dragão e magos |
| `04_forte_niveis.png` | O forte do jogador nos quatro níveis |
| `05_mira_nuke.png` | Proposta de marcação do alvo da nuke |

São montagens de conceito, não telas do jogo. Defeitos conhecidos: nórdicos "andando sobre a água" na invasão naval, dragão pequeno e a mira da nuke ainda crua.

## Arte (`arte/`)

- `folhas/` — folhas de sprite (fundo magenta), uma por unidade ou grupo de objetos: legionário, oficial, dois nórdicos, guerreiro do deserto, mago, navios, forte em quatro níveis, dragão, míssil, silo, catapulta, torre de mago.
- `cenarios/` — terrenos vazios (campo com estrada e praia, costa, planície) e um rascunho de mapa-múndi.

### Regras de estilo

- Cena contida: chão liso, poucas unidades, HUD mínimo. Nada entulhado.
- Soldados pequenos, cores chapadas, contorno escuro, rosto simples com dois olhos.
- Nunca gerar a cena inteira com os bonecos: cada unidade tem a sua folha e é colocada sobre o cenário.
- Pelo menos dois tipos de soldado por tropa, para não parecer clone.
- Nenhum pixel rosa ou roxo do fundo pode sobrar nos bonecos.

## Ferramentas (`ferramentas/`)

Python com Pillow, NumPy e SciPy.

- `bonecos.py` — recorta as folhas. As folhas são desenhadas em blocos (cada "pixel" do desenho ocupa uns 5 a 7 pontos da imagem); `folha3` mede a grade e lê um bloco por pixel, o que mantém olhos e contornos certos. `folha_obj` separa objetos soltos pelo contorno. As duas limpam o rosa.
- `compor.py` — coloca os sprites sobre um cenário, ordenados por profundidade, com sombra, e conta os pixels rosados do resultado.

## Próximo passo

Primeiro protótipo jogável: você contra bots, mapa pequeno com mar, ouro por território, tropas marchando e lutando sozinhas e o forte evoluindo. O online (servidor comandando a partida) vem depois.
