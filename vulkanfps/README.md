# VulkanFPS

FPS original de navegador para o catálogo VulkanGames.

## Build 0.1.0
- Três arenas vulcânicas originais: Cratera Rubra, Fornalha 09 e Cânion Obsidiana.
- Modo treino com drones controlados pelo jogo.
- MAGMA-9, OBSIDIAN AR e FISSURE SG.
- Controles de teclado/mouse e layout touch.
- Salas online FFA em Cloudflare Durable Objects, até 8 pilotos por sala.

## Multiplayer
O código do Worker e a configuração Wrangler estão neste diretório. O endpoint de partidas usa `wss://vulkanfps-multiplayer.enzolas140.workers.dev/room/CODIGO`.

Este é um protótipo original, não uma cópia de Veck.io ou RIVALS. A implementação multiplayer é inicial; ainda não inclui anti-cheat de produção, matchmaking ranqueado ou persistência de estatísticas.
