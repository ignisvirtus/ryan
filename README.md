# Jogo de guerra por território (nome provisório)

Jogo de estratégia online, ao vivo, em pixel art. Este repositório guarda a **ideia**, os **conceitos visuais**, as **peças de arte** e um **primeiro protótipo jogável** (você contra bots, ainda sem online).

## A ideia

Você entra numa partida com dezenas de civilizações espalhadas por um mapa de continentes e ilhas. Algumas são jogadores de verdade e o resto são bots. Cada um começa com uma região e um acampamento de madeira, e tem **35 minutos** para virar um império.

**A tela é o mapa, e o mapa tem vida.** Um mundo dividido em regiões, visto de cima em pixel art. Em vez de só cor pintada, você vê as coisas acontecendo: os fortes de cada região, os soldadinhos marchando pelas estradas, as batalhas nas fronteiras e os navios no mar. Dá para afastar a câmera e ver o mundo, ou aproximar e ver a luta.

### Como se joga

- **Tropa é uma reserva que cresce sozinha.** Para atacar, você escolhe quanto mandar (10, 25, 50 ou 75%) e clica na região vizinha. Sai um exército daquele tamanho, que marcha, encontra os defensores e luta sozinho. Se vencer, cerca o forte; se derrubar o forte, a região muda para a sua cor.
- **Várias frentes ao mesmo tempo:** enquanto um exército luta, você já mandou outros dois. O jogo é decidir onde pôr a força.
- **Economia simples:** o único recurso é o ouro, que entra por segundo e cresce com o território. Sem madeira, ferro, comida nem árvore de tecnologia.
- **Barra de compras**, tudo em ouro: tropa extra, navio, nível do forte, equipamento, silo, torre de magia.
- **Forte que evolui:** acampamento → forte de madeira → fortaleza de pedra → castelo.
- **Mar:** barcos levam tropas para outras terras, e navios de guerra disputam o mar.
- **Civilizações diferentes por região,** cada uma com seus soldados: romanos, nórdicos, guerreiros do deserto, magos e outras.
- **Bots** com nome, que propõem aliança e atacam.
- **Proteção no começo:** nos primeiros minutos ninguém ataca jogador, só se expande.
- **Fim de jogo:** o **silo** lança uma **nuke** (você clica no alvo, vê o raio da explosão, confirma, e o mundo inteiro é avisado) e a **torre de magia** invoca **dragões**. São caros: quem guarda ouro para eles passa a partida com menos tropa.
- **Vitória:** por porcentagem do mundo dominada, ou quem tiver mais quando o relógio de 35 minutos zerar.

### De onde vem cada coisa

- **Ideia original:** civilizações por região, tropas visíveis lutando, forte por níveis, magia e dragões, equipamentos, partida de 35 minutos, visual em pixel art.
- **Do RoWorld (Roblox):** reserva de tropas com ataque por porcentagem, ouro por segundo, barra de compras, barcos, nuke com aviso global, bots com aliança, proteção inicial, vitória por porcentagem do mundo.
- **Do RoWorld ficou de fora:** o mapa-múndi real (o mundo é nosso), a pintura quadradinho por quadradinho (aqui se conquista a região inteira, tomando o forte) e o arsenal permanente comprado fora da partida.
- **De Clash of Clans:** o forte que evolui de aparência a cada nível.

## Protótipo (`jogo/`)

Você (Roma, vermelho) contra 17 civilizações bot num mundo de 72 regiões.

**Como rodar:** na pasta `jogo`, `python -m http.server 7961` e abrir `http://localhost:7961`. (Precisa de servidor: o jogo carrega os arquivos de `dados/`.)

**Como jogar**
- **Arrastar** o mapa com o mouse; **roda do mouse** aproxima e afasta; clicar no **minimapa** leva a câmera até lá.
- **Clicar numa região vizinha** (por terra ou do outro lado do mar) manda um exército com a porcentagem escolhida da sua reserva. Ele marcha (ou navega), luta no forte e toma a região se for mais forte que a defesa.
- **1 a 4** (ou as placas embaixo): tamanho do ataque, 10, 25, 50 ou 75%.
- **Clicar numa região sua** seleciona; **F** evolui o forte dela (mais defesa, mais tropa e mais ouro). **T** compra um lote de tropas.
- **S** constrói um **silo** na região selecionada. **B** entra na mira da **bomba**: clique em qualquer região do mundo (Esc cancela). Todos são avisados, há contagem de 12 segundos, e a região atingida é arrasada: vira terra livre e o dono perde 30% da reserva.
- **N** compra um **navio de guerra** para a região selecionada (até 4). Ele fica no mar e atira sozinho em transportes e navios inimigos no alcance. Clique no navio e depois num ponto do mar para movê-lo.
- Os soldados andam só por terra, contornando baías; para atravessar o mar embarcam num barco e desembarcam do outro lado.
- **Combate:** o ataque vence se for maior que a defesa da terra. Defesa de terra livre é a guarda dela; defesa de civilização é o bônus do forte mais 30% da reserva do dono. A placa sobre cada terra atacável mostra a defesa: verde se o ataque escolhido vence, vermelha se perde.
- **H** abre a ajuda; **C** volta a câmera para a sua capital. Um painel de objetivo guia os primeiros passos.
- **Onde nascer:** a partida abre com o mundo inteiro e uma placa em cada civilização; você clica na vaga onde quer nascer. O povo vem do bioma da capital (neve, tundra e floresta: Nórdicos; deserto e estepe: Deserto; terra roxa: Magia; campo, selva e rocha: Cidade).
- **Construções (estilo RoWorld):** uma barra só embaixo. Clique no ícone e depois numa terra sua; clicar de novo na mesma construção sobe o nível (até 3). Forte (defesa, até 4), cidade (+1100 no limite de tropas por nível), fábrica (+6 ouro/s por nível) e porto (ataque por mar; cada nível libera um navio de guerra). Terra tomada perde um nível de cada construção.
- **Fábrica e porto (comércio):** cada porto manda navios mercantes para outro porto próximo; ao chegar, o dono ganha ouro (e o porto de destino ganha 40%). Nível do porto = navios mais frequentes; fábrica na mesma terra = carga 50% maior por nível. Navio de guerra inimigo afunda mercante. Fábrica solta moedas a cada 6 s.
- **Barco de tropas:** o ataque por mar sai do porto: a tropa pula no barco, ele parte devagar, navega com rastro de espuma, freia, encalha na praia, a tropa pula fora e o barco vazio vai embora.
- **Dicas visuais:** passar o mouse numa terra atacável desenha a seta do ataque (verde vence, vermelha perde); seta guia aponta o ícone da fábrica e depois a terra; clicar em terra que exige porto já entra no modo de construir porto.
- **Saíram para simplificar:** vagas por terra, muralha, torre, arsenal, catapulta, aríete e navio de cerco (a arte continua em `arte/folhas`).
- **Equilíbrio:** todos começam só com a capital. Império grande rende menos tropa por terra, a capital defende 60% melhor e quem ficou com uma terra só defende 40% melhor. Os valores ficam em `CFG` (`expTeto`, `capitalDef`, `reduto`) e foram calibrados com partidas só de bots (`G.obs=true`).
- **Capitais:** não vêm mais fixas do mapa. Ao carregar, o jogo distribui as 18 capitais (`sorteiaCapitais`, sempre o mesmo resultado) para cada uma ter uma fatia parecida de terras próximas e de vizinhos. Para medir: no console, `await import('./mede.js'); tenta(18)`.
- **Povos:** são Cidade (fortes mais baratos e resistentes; bomba), Nórdicos (barcos rápidos, saque ao conquistar; Martelo de Thor), Deserto (marcha rápida; tempestade de areia) Magia (mais ouro, ataque à distância; dragão), Selva (emboscada: quem ataca terra da selva perde 15% antes da luta; serpente gigante) e Montanha (arqueiros, mais ataque e forte um pouco melhor; avalanche). O povo vem do bioma da capital: campo = Cidade, neve/tundra/floresta = Nórdicos, deserto = Deserto, terra roxa = Magia, selva = Selva, estepe/rocha = Montanha. Cada povo tem seu barco de transporte, seu navio de guerra, seu prédio e seu especial; os especiais têm o mesmo efeito da bomba. **P** volta à escolha.
- **Espaço** pausa; **+** e **-** aceleram e desaceleram (para teste).
- Nos primeiros 2 minutos e meio há **proteção**: só dá para tomar terra de tribo livre.
- Vence quem dominar 60% do mundo, ou quem tiver mais regiões aos 35 minutos.

**O que ainda não tem:** online, magia e dragões, equipamentos, diferença de regra entre civilizações, som.

Os números do jogo ficam em `CFG`, no topo de `jogo/jogo.js`. Os dados do mundo são gerados por `ferramentas/exporta.py`.

## Conceitos (`conceitos/`)

| Arquivo | O que mostra |
|---|---|
| `01_batalha_terra.png` | Romanos contra nórdicos numa estrada, com o navio na praia |
| `02_invasao_naval.png` | Desembarque nórdico numa costa defendida |
| `03_fim_de_jogo.png` | Castelo nível 4 sob cerco, nuke caindo, dragão e magos |
| `04_forte_niveis.png` | O forte do jogador nos quatro níveis |
| `05_mira_nuke.png` | Proposta de marcação do alvo da nuke |
| `06_tela_do_mapa.png` | A tela principal: um pedaço do mundo, com fortes por nível, exércitos, batalhas, navios, HUD e minimapa |
| `07_mundo_inteiro.png` | O mundo todo visto de longe: 72 regiões, 18 civilizações |

São montagens de conceito, não telas do jogo. Defeitos conhecidos: nórdicos "andando sobre a água" na invasão naval, dragão pequeno e a mira da nuke ainda crua.

## Arte (`arte/`)

- `folhas/` — folhas de sprite (fundo magenta), uma por unidade ou grupo de objetos: legionário, oficial, dois nórdicos, guerreiro do deserto, mago, navios, forte em quatro níveis, dragão, míssil, silo, catapulta, torre de mago, natureza (árvores, montanhas, pedras, cacto, cristal) e as peças do HUD.
- `cenarios/` — terrenos vazios das cenas de batalha (campo com estrada e praia, costa, planície). O mapa-múndi não é imagem: é gerado por código (ver `ferramentas/terreno.py`).

### Regras de estilo

- Cena contida: chão liso, poucas unidades, HUD mínimo. Nada entulhado.
- Soldados pequenos, cores chapadas, contorno escuro, rosto simples com dois olhos.
- Nunca gerar a cena inteira com os bonecos: cada unidade tem a sua folha e é colocada sobre o cenário.
- Pelo menos dois tipos de soldado por tropa, para não parecer clone.
- Nenhum pixel rosa ou roxo do fundo pode sobrar nos bonecos.
- O mapa-múndi é gerado por código, com chão liso; a IA desenha só peças soltas (bonecos, construções, natureza, HUD), nunca a cena ou o mapa inteiro.

## Ferramentas (`ferramentas/`)

Python com Pillow, NumPy e SciPy.

- `bonecos.py` — recorta as folhas. As folhas são desenhadas em blocos (cada "pixel" do desenho ocupa uns 5 a 7 pontos da imagem); `folha3` mede a grade e lê um bloco por pixel, o que mantém olhos e contornos certos. `folha_obj` separa objetos soltos pelo contorno. As duas limpam o rosa.
- `compor.py` — coloca os sprites sobre um cenário, ordenados por profundidade, com sombra, e conta os pixels rosados do resultado.
- `terreno.py` — gera o mundo por código: continentes e ilhas por ruído, biomas por latitude e umidade, chão liso em poucos tons, praia e água rasa. Cada semente dá um mundo diferente.
- `mundo.py` — divide o mundo em regiões, distribui civilizações, fortes, natureza, exércitos e navios, e monta a tela com HUD e minimapa. `ESP` controla o espaço entre os fortes.
- `hud.py` e `fonte.py` — o HUD montado com as peças das folhas e uma fonte em pixel 5x7 própria.
- `mapa.py` — peças em comum (cores das civilizações, tingimento das bandeiras).

Para rodar as ferramentas, as folhas precisam estar na mesma pasta dos scripts.

## Próximo passo

Primeiro protótipo jogável: você contra bots, mapa pequeno com mar, ouro por território, tropas marchando e lutando sozinhas e o forte evoluindo. O online (servidor comandando a partida) vem depois.
