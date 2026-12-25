# UnslopAnything — Defesa Digital, revisão 0.2

Comando: treat. Escopo: montagem da equipe, escolha inicial, combate, consulta e recompensa.

## Direção
- Produto: defesa automática por ondas com parceiros Digimon.
- Uso: toque com uma mão na tela vertical ou acompanhamento no desktop.
- Caráter: tático, legível, contido.
- Destaque: personagens e HP da base, não o cromo.
- Assinatura: medidor segmentado de energia digital.

## Diagnóstico
- Crítico: interface de combate excedia 640 px e rolava o cabeçalho, controles de 37×36 px, etiquetas de aliados ~6–8 px, foco retornava ao BODY após selecionar parceiro. Reproduzido nos playtests.
- Notável: desktop desperdiçava espaço; reservas pareciam interativas mas não eram; recompensas genéricas sem impacto quantitativo; escolha acidental definitiva; títulos em uppercase espaçado, gradientes, sombras decorativas.
- Menor: marca de protótipo desatualizada.

## Tratamento
- Layout de seleção compactado com CTA sticky; 4 colunas desktop, 2 colunas celular; prévia de linha evolutiva, papel e status de 5/5.
- HUD e controles agora cabem em 320×568 a 1920×1080; batalha sem scroll. 44×44 px para ações principais.
- Área de combate ampliada, máscaras visuais em sprites sombreadas e tamanho por estágio; nomes, níveis, XP, carga e reserva em botões HTML. Consulta pausa e permite visualizar alcance efetivo.
- Desktop utiliza painéis de equipe e informação da horda/golpes ativos. Dados derivam do respectivo estado atual.
- Seleção via teclado não perde foco; modais têm nome acessível, foco contido e retorno; Escape cancelável apenas onde existe ação reversível.
- Cartões de recompensa selecionáveis e confirmação explícita, contraste de tipos e valores atuais/novos; aviso não bloqueante após recrutamento, evolução, reparo ou melhoria.
- Paleta simplificada da identidade Mundo Digital; gradientes/sombras cosméticas removidos; foco perceptível e suporte a redução de movimento.

## Verificação
- Detector estático original da skill: 3 arquivos, 6 achados (accent-word, animate-layout, default-font, glow-shadow, heavy-weight, token-sprawl). Depois: 3 arquivos, 0 achados, sem arquivos ilegíveis/ignorados.
- Wiring: 27/27 IDs, 1/1 link, 3/3 arquivos preservados.
- Chromium headless nos tamanhos 320×568, 360×640, 375×667, 390×844, 768×910, 1280×900, 1920×1080: seleção, foco, limites, início, pause, speed, consulta aliado/reserva, recompensa confirmada, próxima onda, saída, sem exceções JS.
- Evidência visual: .test-roster-360.png, .test-360.png, .test-1280.png. Playtests externos de 20 min e testes do motor registrados separadamente.
- Performance: não perfilada. Não avaliado: iPhone físico, Safari, leitores de tela físicos; protótipo mantém tema escuro como identidade.

## Pontuação (0–4, avaliação da interface auditada)
| Dimensão | Antes | Depois | Evidência |
|---|---:|---:|---|
| Caminho | 2 | 4 | CTA visível, combate sem scroll, confirmação de recompensa |
| Verdade | 2 | 4 | reserva consultável, deltas baseados nos dados atuais |
| Adequação web | 2 | 3 | grid adaptativo e controles reais, Canvas ainda é parte visual |
| Estados e entrada | 2 | 3 | foco, selecionado, modal, vitória/derrota e pausa |
| Acesso | 1 | 3 | rótulos HTML, foco, alvos 44 px; leitor físico não testado |
| Identidade | 2 | 4 | personagens legíveis, arena e controles coerentes |

## Textos reescritos
- "Monte sua equipe": título sem palavra destacada decorativa.
- "Equipe completa · desmarque para trocar": feedback do limite.
- "Escolha uma recompensa", "Selecione uma opção e confirme para começar a próxima onda." e "Confirmar e continuar": instruções honestas para nova ação.
- "Versão 0.2": marcador da revisão.

## Complementos da segunda rodada
- Novos sprites e cenário aplicados; proporções de estrutura respeitadas, parede modular alinhada à colisão. Personagem de tamanho proporcional ao estágio.
- Consulta de inimigo acessível no Canvas por Enter/Espaço (inimigo mais próximo), consulta de aliado exibe alcance no campo, efeito especial atual, DPS nominal, evolução e condição.
- Onda elite identificada no HUD; painel desktop indica inimigos ativos por espécie e estágio, futuros spawns e golpes da equipe.
- Tampouco há telemetria de contribuição por aliado: DPS mostrado é nominal, não dano efetivamente causado.
- Passadas adicionais: 640×450 (reflow equivalente ao desktop reduzido) e 844×390 em paisagem, sem overflow horizontal/vertical na batalha; nenhum erro JavaScript. Zoom nativo do navegador a 200% e Safari real não foram medidos.

## Olhar independente (após)
- Revisão de screenshots sem contexto recomendou nomes/níveis maiores, contorno sutil para inimigos escuros e barra de HP desktop mais proporcional. Implementado: texto de parceiro 11 px com quebra em duas linhas quando necessário; rim sutil de contraste para silhuetas escuras; barra HP desktop limitada a 650 px.
- Teste final em nove viewports após essas mudanças: passou; zero exceções JavaScript. Scanner 0 achados, wiring preservado. A falta de ação entre recompensas é intencional ao formato de combate automático, e mudanças maiores de agência aguardam decisão do autor.
