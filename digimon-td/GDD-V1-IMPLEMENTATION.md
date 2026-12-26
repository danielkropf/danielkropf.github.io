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
A primeira versão funciona localmente e permite transferir o arquivo de save. O esquema isolado e adaptador de nuvem com revisão CAS estão preparados, mas configuração depende da autorização para um projeto Supabase separado e teste de autenticação/contas. Não usar os bancos de outros projetos nem chaves secretas no frontend. Não alegar sincronização automática até configurar e testar a troca de dispositivo real.

## Testes
npm test: 10 suítes integradas, incluindo evolução ramificada com checkpoint, dano excedente, perda e reposição, compra/transferência, caminho de bioma, coleção, determinismo de reinício e dez runs simuladas (7 vitórias, 3 derrotas com estratégia de teste).
npm run test:browser: Chromium em 320×568, 390×844, 1280×900, navegação, escolha, mira, dados, velocidade, preparação, retorno ao menu, reload e salvamento. Verificar visual de interface mobile e desktop.
Testes restantes: sincronização real entre contas/dispositivos, conflito de escrita real, balanceamento em sessões humanas longas, maior cobertura de efeitos, conteúdo, refinamento de pixel art e acessibilidade.