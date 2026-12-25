# Digimon · Defesa Digital

Versão jogável 0.2. Fan game independente, sem monetização. Página autônoma: abra /digimon-td/ em um servidor HTTP estático (por exemplo, `python -m http.server 8000` na pasta). Não há dependências externas de execução nem música.

## Estrutura

- `DESIGN.md`: inventário inicial de assets, linhas, ataques, inimigos, evolução e regras.
- `data.js`: dados e cálculo de atributos de parceiros/inimigos.
- `engine.js`: simulação independente da apresentação; ataques automáticos, XP, níveis, progressão, status, ondas, recompensas e derrota.
- `app.js`, `index.html`, `style.css`: interface responsiva em português; Canvas e DOM. As rodas da partida ficam congeladas nos menus de recompensa e de inspeção.
- `assets/sprites/<slug>.png`: sprites; `assets/eggs/<slug inicial>.png`: ovos; `assets/arena.webp`: arena. O carregamento é assíncrono; rótulos identificam entidades se o recurso falhar.
- `npm test`: testes de regras/simulação com RNG determinístico.
- `node browser-test.mjs`: teste local por Chrome Headless (Windows, Chrome instalado) com CDP e Node 24, incluindo viewports móveis e desktop, sem abrir janela de usuário. Gera capturas temporárias `.test-*.png` para inspeção.

## Ajustes do protótipo em relação ao balanceamento inicial

O primeiro conjunto de números encerrava sistematicamente as partidas na onda 9, antes da possibilidade prática de experimentar todas as formas e inimigos. Após simulação:
- Dano por estágio passou para [16, 34, 60, 115, 220, 410].
- Novos estágios inimigos nas ondas 1/3/6/11/17/23; quantidade por onda 9+floor(1,6×(onda−1)); cadência inicial 1,45s multiplicada por 0,975 a cada onda com piso de 0,27s.
- Escala de HP inimigo 1,035 por onda, dano 1,018 por onda; a base absorve 40% de dano inimigo (ainda 450 HP), evitando derrotas sem tempo para reagir. Movimento e XP seguem a proposta.
- Os tipos mais fortes continuam aumentando sem limite. Um jogo de cinco parceiros tende a ser mais resiliente; não há vitória final nem limite de ondas.
- Mantém exatamente uma técnica por aliado, e a evolução troca a técnica. Upgrades persistem. Efeitos e atributos são balanceamento do jogo, não estatísticas canônicas.
- Ataques à distância usam projéteis teleguiados; o feixe de Patamon evoluído atravessa alvos. Os ataques em área secundária causam uma fração do dano do alvo primário.
- Reparo de 8% da base é oferecido quando houver dano. As cartas de ovo e evolução são garantidas quando disponíveis, e as demais opções são sorteadas sem duplicatas.

## Validação realizada

- Testes unitários/simulação: 8 iniciais, 48 formas, 18 inimigos, restrição a cinco parceiros, XP integral em campo, reserva não ganha XP, evolução por requisito, persistência de upgrades, limites de alcance/recarga, pausa, projétil guiado, derrota, recompensa e ondas longas.
- Simulação seed 12: seis das oito equipes rotativas chegaram à onda 26 (25 ondas concluídas, 700 inimigos derrotados), duas demais foram derrotadas na 23ª onda. Os 18 tipos inimigos apareceram. Não significa garantia de sobreviver com toda composição ou toda escolha.
- Abertura: 30 sementes para cada um dos 8 iniciais (240 partidas solo). Todos concluíram a primeira onda; 418–450 HP restantes e 20–27 segundos de combate por abertura.
- Chrome Headless: viewports 360×640, 390×844 (tamanho lógico aproximado de iPhone 13) e 1280×900. Verificadas seleção, limite de cinco, início, pausas, 2×, recompensa, próxima onda e saída, sem exceções JS. Safari real no iPhone e sensibilidade de balanceamento com jogadores humanos ainda não foram validados.

## Arte e interface v0.2

- 48 formas aliadas e 18 inimigos com sprites originais e individuais gerados por OpenAI ImageGen. Nenhum dos 66 personagens usa placeholder.
- 8 Digiovos inspirados nos parceiros, arena de floresta digital, base, barreira modular e pedestal reilustrados. Ícones de recompensa e projéteis foram desenhados para funcionar em tamanhos pequenos. Nenhum novo uso do Higgsfield: as artes v0.1 permanecem disponíveis no histórico do Git.
- A interface se adapta a celulares pequenos em retrato e ao desktop com painéis de informações. Controles acessíveis, equipe e reservas identificadas, inspeção de atributos, progresso, recarga e XP, seleção de recompensa com confirmação e comparações concretas entre antes/depois.
- A evolução disponível é oferecida em rodízio entre os aliados elegíveis, evitando favorecer repetidamente um mesmo parceiro. Talento só aparece quando melhora um efeito que a forma atual consegue usar. A mecânica central continua inalterada: combate automático, três opções/uma recompensa, até cinco parceiros e ondas sem fim.
- Revisão de interface com UnslopAnything (erkamyaman/unslop-anything) e playtests independentes; relatório e testes de navegação documentam verificações e limites. Som e música não adicionados.

- A dificuldade acelera apenas depois da onda 30: HP inimigo recebe um multiplicador adicional de 1,04 por onda. Em oito simulações seed 12, as seis equipes que antes continuavam com HP intacto/alto na onda 80 agora foram derrotadas entre as ondas 46 e 58; as duas derrotas anteriormente na 23 continuam iguais. O jogo segue endless, sem limite artificial.

Detalhes das tres sessoes reais de 20 minutos e do tratamento: [PLAYTEST.md](PLAYTEST.md).
