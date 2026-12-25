# Playtest v0.1 e revisao v0.2 - 25/12/2026

Foram realizadas sessoes independentes em Chromium real, com interacoes na interface e relogio de parede, em instancias isoladas. Os resultados abaixo sao da versao publicada v0.1, antes das correcoes, e nao representam uma prova de dificuldade da v0.2.

| Sessao | Tela | Duracao real | Resultado | Excecoes JS |
|---|---|---:|---|---|
| Desktop, velocidade 1x | 1280 x 900 | 20:00,235 | Onda 32 concluida, 1.075 inimigos, 450/450 HP, cinco Mega | 0 |
| Mobile, toque, velocidade 1x | 360 x 640 | 20:00,59 | 31 ondas concluidas, onda 32 em andamento, 1.067 inimigos, 441/450 HP, cinco Mega | 0 |
| Acessibilidade/repeticao, 1x ate 3:40; depois 2x | 768 x 910 | 20:00 | 52 ondas concluidas, onda 53 em andamento, 2.634 inimigos, 432/450 HP, cinco Mega | 0 |

## Achados convergentes e tratamento

1. Cabecalho sumia com rolagem no mobile; CTA inicial ficava fora da tela e a arena era estreita. Refeito layout responsivo, CTA visivel, controles de pelo menos 44 px e combate sem rolagem.
2. Nomes e numeros eram pequenos; reservas pareciam vagas indistintas. Criados botoes HTML de equipe/reserva, estados de XP, recarga, nivel, forma e evolucao disponivel; foco e teclado preservados.
3. As recompensas nao explicavam a mudanca, e tocar acidentalmente confirmava. As cartas exibem comparativos, efeitos e tipo; a selecao agora aguarda confirmacao. Talentos sem efeito imediato nao aparecem. Evolucao roda entre parceiros elegiveis para evitar exclusao repetida.
4. Artes antigas pequenas, pouco fiéis e com placeholders. Substituidos todos os 66 sprites por arte original reconhecivel, mais 8 ovos, cenario, base, barreira, pedestais, icones e efeitos. O tratamento visual favorece leitura da batalha em vez de excesso de ornamentos.
5. A maior parte da partida era assistir ao combate automatico. Mantida a decisao central de uma recompensa por onda e a natureza automatica pedida. Acrescentados progresso, resumo de inimigos, avisos de elite, painel de habilidades e feedback nao bloqueante.
6. As estrategias de evolucao foram muito fortes e os niveis passaram de 190 nas sessoes 1x e chegaram a aproximadamente 400 na sessao com 2x. A v0.2 aumenta a pressao de HP apenas depois da onda 30, mantendo o comeco e a curva de evolucao. Simulacoes seed 12 compararam quatro curvas de late game; a escolhida (1,04 extra por onda a partir da 31) derrotou seis equipes entre as ondas 46-58, que antes chegavam a 80 com HP alto. Duas equipes que nao superavam a onda 23 mantiveram o resultado. A distribuicao de XP, o valor relativo de melhorias e recrutamento e a atividade durante ondas permanecem pontos para a avaliacao do jogador, sem redesenho arbitrario na revisao de interface.

## Verificacao da nova versao

- Testes deterministas de dados, evolucao, ataque, HP, progressao, arquivo de sprite RGBA para cada personagem e ofertas efetivas.
- Nove viewports Chromium, de 320 x 568 a 1920 x 1080, incluindo paisagem e reflow de janela pequena; selecao, foco, inicio, reserva, consulta, pausa, velocidade, escolha, confirmacao, onda seguinte e saida.
- UnslopAnything original: 6 achados estaticos antes, 0 depois, wiring 27/27 IDs preservados. Auditoria salva em .unslop-anything/visits/2026-12-25-1510-defesa-digital.md. A contagem do detector nao e uma nota universal de qualidade.
- Revisao visual independente dos screenshots finais; corrigidos nomes pequenos e contorno dos inimigos escuros.
- Safari real, leitor de tela fisico e balanceamento de longo prazo por jogadores humanos nao verificados.
