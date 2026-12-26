# DigiTD — versão 0.3 (validação do GDD v1.0)
A versão 0.2 continua em legacy.html. A primeira aventura é curta (três ondas por bioma, três biomas por rota, nove ondas até vitória) para validação de mecânicas, não duração final de duas horas.

## Implementado
- Escolha de 1/3 ovos, recrutamento em ondas pré-definidas, duplicatas, limite 5 e reposição extra após baixa.
- Maturidade individual, XP compartilhada e individual; cartas por maturidade, evolução automática e grafo ramificado com afinidade, KP e desempates; herança de atributos.
- HP individual e total, ordem de dano, excesso, equipamentos retornados, cura explícita, sete prioridades de alvo e recarga individual.
- Floresta inicial, rota sorteada entre gelo/ruínas, núcleo final, miniboss por bioma, loja, escolha de rota, compras, cura, reroll e inventário.
- Coleção, desbloqueios e XP/marcos por forma. Vitória/derrota, recorde pessoal e continuação endless.
- Layout vertical, controles de velocidade 1/2/4x, tutorial contextual básico, checkpoint início de onda, salvamento automático em preparação e export/import.
- Sprites/cenário provisórios; catálogo e parâmetros de balanceamento são hipóteses, não decisões finais. Ainda não há áudio.

## Sincronização
Ativada na versão 0.3.1. Veja abaixo os testes e instruções de conciliação.

## Testes
npm test: 10 suítes integradas, incluindo evolução ramificada com checkpoint, dano excedente, perda e reposição, compra/transferência, caminho de bioma, coleção, determinismo de reinício e dez runs simuladas (7 vitórias, 3 derrotas com estratégia de teste).
npm run test:browser: Chromium em 320×568, 390×844, 1280×900, navegação, escolha, mira, dados, velocidade, preparação, retorno ao menu, reload e salvamento. Verificar visual de interface mobile e desktop.
Testes restantes: login e confirmação de e-mail no iPhone/PC do jogador, balanceamento em sessões humanas longas, maior cobertura de efeitos, conteúdo, refinamento de pixel art e acessibilidade.
## 0.3.1 - Cloud save
- Separate DigiTD Supabase project (free active slot, Sao Paulo); only the publishable client key is present in the public site. FM-DataTracker paused with authorization; Fluxo unaffected.
- Email/password authentication, save profile and run checkpoint, explicit manual sync, local export/import. Restore restarts an interrupted wave at its initial snapshot.
- RLS limits each authenticated account to its own row; anonymous REST is denied. Monotonic revisions prevent stale device overwrites.
- Reconciliation compares content with the last acknowledged per-account baseline, not client timestamps. Divergent saves require an explicit choice and both versions are recoverable as local JSON backup exports. The server is never overwritten automatically on divergence.
- Live validation used a disposable synthetic account, two authenticated REST sessions and a headless browser at a 390px mobile viewport; verified checkpoint/collection carryover, revision conflict, explicit divergent-save choice, local backup, and reload.
- Email confirmation must be done by the player; the Supabase hosted default mailer may restrict recipients to project team members. If the confirmation redirects away from the game, reopen the game and sign in. The actual iPhone/PC user login remains for Daniel's own test.
- `npm run test:sync` runs mock provider and reconciliation suites; `npm run test:sync:browser` needs DIGITD_TEST_EMAIL and DIGITD_TEST_PASSWORD for an isolated disposable fixture already holding a wave-one checkpoint. Never place credentials in source.
