# Digimon Tower Defense — protótipo 0.1
Projeto independente, fan game não oficial e sem monetização. Endereço planejado: danielkropf.github.io/digimon-td/. Preservar toda a página profissional e demais jogos.

## Loop e interface
Arena vertical mobile-first (360×640 lógicos), inimigos entram por cima (y=15) e avançam em direção ao muro (y=500); 5 posições estáticas abaixo (x=40,110,180,250,320; y=530). Jogador leva 1–5 linhas distintas e escolhe qual começa na posição central. Reservas só entram por recompensa de ovo. Combate automático, sem movimentação manual; pausa e velocidade 1×/2×. HP da base 450; não há HP próprio de aliados nesta versão. Os inimigos param ao entrar no seu alcance de ataque ao muro e atacam repetidamente. Derrota imediatamente ao zerar HP. Uma onda termina quando a fila e inimigos vivos acabam. A tela de recompensas interrompe tempo e ataques; escolha uma de três cartas e inicie a próxima onda. Recorde salvo localmente, opção de recomeçar. Todos os sprites e ilustrações gerados no Higgsfield; elementos funcionais (barras, textos, hitboxes e partículas de feedback) renderizados por CSS/Canvas, sem cópia do material das referências. Sem música nesta versão.

## Evolução e XP
Seis estágios: Bebê I → Bebê II → Criança/Rookie → Adulto/Champion → Perfeito/Ultimate → Mega. Cada parceiro em campo recebe integralmente XP do inimigo derrotado; reservas recebem 0. Entram Lv1, evoluem mantendo XP, nível e upgrades. XP necessário para próximo nível = 18 + 8×(L−1); carregar excedente. Evoluções somente por carta entre ondas e quando nível mínimo 2/4/7/11/16 (respectivamente). Um golpe automático por Digimon ativo: evoluir troca o golpe pelo próximo da linha, mas preserva melhorias. A expressão “golpes extras” será tratada como melhorias do golpe atual, sem adicionar um segundo golpe simultâneo, conforme requisito de um golpe por aliado. Números são balanceamento inicial, não estatísticas canônicas.

## Aliados: 8 linhas, 48 formas
| Linha | Bebê I | Bebê II | Criança | Adulto | Perfeito | Mega | Papel |
|---|---|---|---|---|---|---|---|
| Tai | Botamon | Koromon | Agumon | Greymon | MetalGreymon | WarGreymon | Fogo e dano em área |
| Matt | Punimon | Tsunomon | Gabumon | Garurumon | WereGarurumon | MetalGarurumon | Lentidão e controle |
| Sora | Nyokimon | Yokomon | Biyomon | Birdramon | Garudamon | Phoenixmon | Alta cadência e multialvo |
| Izzy | Pabumon | Motimon | Tentomon | Kabuterimon | MegaKabuterimon | HerculesKabuterimon | Eletricidade em cadeia |
| Mimi | Yuramon | Tanemon | Palmon | Togemon | Lillymon | Rosemon | Dano contínuo e controle |
| Joe | Pichimon | Bukamon | Gomamon | Ikkakumon | Zudomon | Vikemon | Repulsão e área |
| T.K. | Poyomon | Tokomon | Patamon | Angemon | MagnaAngemon | Seraphimon | Alcance e perfuração |
| Kari | YukimiBotamon | Nyaromon | Salamon | Gatomon | Angewomon | Ophanimon | Foco em alvo e vulnerabilidade |

Mega da Kari: Ophanimon (rota Adventure 2020). YukimiBotamon também conhecido como SnowBotamon. A escolha da rota não implica evolução exclusiva no cânone.

## Golpes aliados
Listas na ordem dos seis estágios. Dano base por estágio [12,20,34,58,98,165] × multiplicador × (1 + 0,035×(nível−1)) × 1,18^melhorias de dano. CD em segundos; alcance em px. Alvo por maior proximidade do muro dentro do alcance, single ranged perseguidor (retarget uma vez se alvo morrer); tempo de vida de projétil 2,5s; dano no impacto. Multi-alvo seleciona distintos. Efeitos especiais mantêm sua identidade.
| Linha | Golpes (1→6) | Multiplicador | CD | Alcance | Efeito |
|---|---|---:|---|---|---|
| Agumon | Acid Bubbles / Foam / Pepper Breath / Mega Flame / Giga Destroyer / Terra Force | 1,00 | 1,15/1,10/1,20/1,65/2,1/2,6 | 200/215/240/270/300/340 | Explosão [12,16,24,38,52,72] px. |
| Gabumon | Bubble Blow / Bubble Blow / Blue Blaster / Fox Fire / Wolf Claw / Cocytus Breath | 0,87 | 0,90/0,90/1,05/1,15/1,30/1,60 | 220/230/250/280/295/330 | Lentidão 15/18/22/30/35/45%, 1,2–2,5s. |
| Biyomon | Seed Shot / Bubble Blow / Spiral Twister / Meteor Wing / Wing Blade / Starlight Explosion | 0,65 | 0,68/0,65/0,72/0,90/1,0/1,5 | 210/225/260/290/310/345 | 1/1/2/2/3/3 projéteis, último splash 20px. |
| Tentomon | Acid Bubbles / Bubble Blow / Super Shocker / Electro Shocker / Horn Buster / Giga Blaster | 0,8 | 1,05/1,05/1,15/1,35/1,55/1,8 | 210/225/250/260/295/330 | Cadeia 1/2/2/3/4/5 alvos (65px, −20% por salto), stun 0/0/0,2/0,3/0,4/0,55s. |
| Palmon | Bubble Blow / Bubble Blow / Poison Ivy / Needle Spray / Flower Cannon / Thorn Whip | 0,72 | 1,1/1,08/1,3/1,45/1,65/1,9 | 195/210/235/260/290/320 | DoT 20/30/55/65/75/95% em 3s, renova sem empilhar; slow 15% Perfeito+, área 0/0/15/20/28/36. |
| Gomamon | Bubble Blow / Bubble Blow / Marching Fishes / Harpoon Torpedo / Vulcan's Hammer / Arctic Blizzard | 0,90 | 1,18/1,10/1,3/1,55/1,7/2,1 | 200/215/240/265/300/330 | Repulsão 5/7/12/18/24/32px (elite metade), splash 0/0/20/35/45/55. |
| Patamon | Bubble Blow / Bubble Blow / Boom Bubble / Hand of Fate / Heaven's Gate / Strike of Seven Stars | 1,14 | 1,5/1,40/1,55/1,7/2,0/2,3 | 275/295/320/350/400/460 | Guiado nos 3 primeiros, largura feixe 12/16/20, perfura 2/3/5 alvos. |
| Gatomon | Bubble Blow / Bubble Blow / Puppy Howling / Lightning Paw / Celestial Arrow / Eden's Javelin | 0,78 | 0,88/0,85/0,85/0,72/1,2/1,4 | 210/225/240/190/345/405 | Vulnerabilidade +0/0/8/12/18/25% recebido por 2s; Adulto+ crítico 25% ×1,5. |

## Inimigos (18; independentes evolutivamente)
HP, DEF redução percentual; velocidade px/s, dano de cada ataque ao muro, CD s, distância do muro, XP. 3 por estágio. São hordas corrompidas; alguns bebês não são intrinsecamente malignos no cânone.
| Estágio | Nome | HP | DEF | Vel | Dano | CD | Alc | XP | Movimento/padrão/ataque |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| B1 | Kuramon | 12 | 0% | 48 | 4 | 1,15 | 10 | 6 | Reto; Glare Eye |
| B1 | Zurumon | 18 | 8% | 32 | 5 | 1,5 | 12 | 7 | Zigzag lento ±14px; Poison Bubbles |
| B1 | Mokumon | 10 | 0% | 57 | 3 | 0,9 | 8 | 5 | Seno suave ±25; Smoke |
| B2 | Tsumemon | 24 | 5% | 64 | 6 | 0,85 | 10 | 9 | Anda 0,7s / pausa 0,25s; Nail Scratch |
| B2 | Pagumon | 34 | 10% | 40 | 7 | 1,15 | 14 | 11 | Quica em diagonal; Poison Bubbles |
| B2 | DemiMeramon | 28 | 3% | 47 | 10 | 1,6 | 18 | 10 | Passos 1,2s/pausa 0,3s; Small Flame Shot |
| Criança | Impmon | 48 | 8% | 57 | 10 | 0,95 | 20 | 15 | Zigzag rápido ±28; Badaboom |
| Criança | DemiDevimon | 42 | 2% | 69 | 8 | 0,7 | 18 | 14 | Oscilação lateral rápida; Demi Dart |
| Criança | BlackAgumon | 74 | 18% | 40 | 15 | 1,45 | 25 | 19 | Reto pesado; Pepper Breath curto |
| Adulto | Devimon | 120 | 14% | 52 | 21 | 1,3 | 42 | 30 | Diagonal para faixa adjacente; Touch of Evil |
| Adulto | Ogremon | 160 | 25% | 39 | 29 | 1,8 | 18 | 37 | Passos pesados ±20% velocidade; Pummel Whack |
| Adulto | DarkTyrannomon | 190 | 23% | 33 | 34 | 2,2 | 30 | 42 | Acelera até 1,4×; Fire Blast curto |
| Perfeito | Myotismon | 255 | 20% | 45 | 30 | 1,5 | 115 | 65 | Dispara Crimson Lightning à distância |
| Perfeito | SkullGreymon | 410 | 34% | 28 | 48 | 2,7 | 32 | 90 | Reta pesada; Bone Crush |
| Perfeito | LadyDevimon | 230 | 12% | 66 | 25 | 1,05 | 45 | 59 | Swoop lateral ±38px; Darkness Wave |
| Mega | Piedmon | 650 | 23% | 55 | 60 | 1,8 | 48 | 150 | Troca faixa a cada 2s; Trump Sword curto |
| Mega | Machinedramon | 1100 | 42% | 25 | 90 | 3,4 | 120 | 225 | Avanço blindado; Giga Cannon à distância |
| Mega | VenomMyotismon | 880 | 34% | 36 | 80 | 2,65 | 30 | 190 | Marcha irregular e arranque; Venom Infusion |

Apenas Myotismon e Machinedramon atacam de longo alcance. Dano ajustado = máximo de 1, valor arredondado de dano×(1−defesa), com vulnerabilidade e status. Projéteis inimigos causam dano ao impactar. Onda sem limite: novos estágios nas ondas 1/3/6/11/17/23. N = 9 + floor(1,6×(onda−1)); no máximo 65 simultaneamente. Intervalo max(0,27; 1,45×0,975^(onda−1)) s. Mistura 60% estágio atual, 30% anterior e 10% demais liberados; garantir pelo menos um atual. Escalas HP ×1,035^(onda−1); dano ×1,018^(onda−1); velocidade ×min(1,35; 1+0,008×(onda−1)); XP ×(1+0,03×(onda−1)). Após a onda 30, HP multiplica adicionalmente por 1,04^(onda-30). A cada quinta onda um elite do estágio atual, HP 2,4×, dano 1,3×, XP 2×.

## Recompensas de onda (uma escolha)
- Ovo: 1 carta garantida se houver reserva; ovo de um parceiro selecionado ainda não recrutado. Choque instantâneo no início da próxima onda, primeiro slot livre mais próximo do centro, nível 1.
- Evolução: 1 carta quando algum parceiro está elegível. Prioriza o parceiro elegível que está há mais tempo sem receber a oferta, sorteando empates. Nunca retornar estágio/outras linhas.
- Potência: +18% dano.
- Cadência: −12% recarga, mínimo 0,32s.
- Alcance: +10%, máximo 500px.
- Intensificar talento: +20% raio/efeito/DoT, ou +1 projétil até 3 extras, de acordo com a linha. Slow máximo 60%, stun máximo 1,5s. A carta só entra no sorteio se alterar um efeito da forma atual.
- Reparo: +8% HP base, sem ultrapassar máximo, como alternativa se opções limitadas.
Cartas exibem alvo, benefício e próxima forma/requisito. Não repetir a mesma recompensa/aliado nas três opções. Nenhuma escolha automática durante a onda.

## Inventário visual — Higgsfield
| Asset | Quantidade | Organização |
|---|---:|---|
| Parceiros | 48 | 8 atlas 3×2, uma evolução por célula, ordem acima |
| Inimigos | 18 | 6 atlas 3×1, um estágio por atlas |
| Digiovos | 8 | Atlas 4×2; um ovo por linha |
| Arena | 1 | Cenário vertical simples de mundo digital, topo livre e bordas |
| Base, muro e slots | 3 | Atlas de 3 células |
| Ícones | 7 | Ovo, evolução, dano, cadência, alcance, talento, reparo |
| Efeitos | 8 | Bolha, fogo, gelo, raio, planta, luz, água, sombra |
Arte 2D chibi com fundos lisos para recorte, sem texto, sem sobreposição, margens mín. 12%, bandas separadas. Atlas 1536 ou 2048, cada sprite transparente 128–256px e nomes slug lowercase. Para o protótipo, não exigir fidelidade exata; validar existência e legibilidade de cada recorte, gerar novamente apenas se necessário. Reutilizar sprites para seleção/cartas (não gerar extra). Estimativa de 19 gerações, cotar antes. Nenhum áudio necessário.

## Validação antes de publicar
Testar 1–5 da equipe, todos oito iniciais, ovos não duplicados, XP integral individual e reserva nunca ganha, evolução condicionada, upgrades e seus limites, onda pausa até escolha, 18 inimigos com padrões, projéteis perseguidores, defesa, dano/HP da base/derrota, ondas 25+ com desempenho, reinício e recorde; testar interface em 360×640, iPhone 13 e desktop. Publicar apenas nova pasta, não alterar home.
Fontes de nomenclatura consultadas: Digimon Encyclopedia (https://digimon.net/reference_en/), entradas Koromon, Kuramon, Zurumon, Mokumon, DemiMeramon, Ophanimon, HerculesKabuterimon e MagnaAngemon. Balanceamento e implementação são escolhas do protótipo.

## Revisão visual v0.2
- Sprites originais gerados por OpenAI ImageGen: 48 formas aliadas, 18 inimigos, 8 digiovos e nova arena. Todos os Digimon têm arte própria; nenhum placeholder usado nas formas.
- Interface responsiva focada em jogo retrato, com painéis de informação em desktop, controles legíveis e comparativos nas recompensas.
