# Plano de integração NextOS → GEX

## Objetivo

Permitir que um visitante selecione um APK ARM64, prepare os arquivos do jogo e, para títulos compatíveis, execute o código nativo Android em um loader NextOS dentro do Linux AArch64 do GEX, no próprio navegador. O objetivo não é iniciar um Android completo e não é converter qualquer APK automaticamente.

## Arquitetura alvo

1. **Página web:** recebe APK/XAPK/APKS localmente. Para APK padrão, extrai lib/arm64-v8a, assets e OBB; analisa ELF64, DT_NEEDED, imports e exports. Mantém um perfil local por jogo.
2. **Guest GEX:** o runtime stellite-gex inicia Linux AArch64 e possui userspace glibc, SDL2 e bibliotecas gráficas convidadas. A página fornece MesaGl, WebAudio e Gamepads.
3. **Loader NextOS:** compilar so_util + template/shims como executável Linux AArch64/glibc. O binário do loader roda como processo convidado do GEX; a .so Android ARM64 é mapeada pelo loader, não interpretada diretamente por JavaScript.
4. **Compatibilidade:** android_shim fornece NativeActivity/AInputQueue/AssetManager; jni_shim fornece a superfície JNI mínima; Bionic/pthread bridges atendem diferenças de ABI. O carregamento e a resolução de imports precisam sinalizar funções ausentes, nunca assumir sucesso silencioso.
5. **Gráficos/áudio:** EGL shim usa janela/contexto SDL2; chamadas GLES passam pelo Mesa GEX e pela ponte WebGPU. OpenSL ES shim envia áudio para SDL2, cujo dispositivo de áudio convidado chega ao WebAudio do GEX.
6. **Entrada:** Gamepads do runtime GEX alimenta a pilha de input do Linux convidado; SDL2 e android_shim convertem os eventos para eventos Android. A tabela capturada pela página deve ser carregada pelo launcher e aplicada antes de android_main.
7. **Perfis:** guardar pacote, biblioteca principal, package name, entry mode, API gráfica, resolução, áudio, keymap, gamepad map e arquivo .conf/.cfg associado. Exportar/importar perfil JSON para compartilhar configuração sem redistribuir o APK.

## Implementado no site

- Extração/análise local de APK e inventário de .so.
- Identificação de ELF64 little-endian AArch64 por biblioteca.
- Leitura de section headers, .dynsym, .dynstr, .dynamic e entradas DT_NEEDED.
- Classificação de símbolos importados (JNI, Android Native, EGL, GLES, OpenSL ES, pthread, ARM ABI, C++ ABI e libc/outros).
- Detecção de exports android_main, JNI_OnLoad e Java_*.
- Perfil salvo no navegador, editor de teclas, captura de Gamepad API e importação que preserva o .conf/.cfg original.
- ZIP de preparação com arquivos extraídos, relatório ELF, plano de compatibilidade e perfil.

## Próximas etapas obrigatórias antes de habilitar Jogar

1. Fixar uma revisão NextOS e copiar/compilar os fontes necessários com LICENSE/NOTICE.
2. Adaptar o entrypoint do template para receber caminho da biblioteca, package name, OBB/assets e configuração via argumentos/JSON, em vez de SO_NAME compilado.
3. Adaptar o resolver para lidar com DT_NEEDED, símbolos Bionic, EGL/OpenSL ES e imports ausentes. Gerar relatório de imports não resolvidos. new-port.sh hoje é gerador de esqueleto e pressupõe trabalho por jogo; não é um loader universal pronto.
4. Cross-compilar o executável AArch64 para o glibc/SDL2 presentes no rootfs GEX. Não compilar contra bibliotecas do host x86_64.
5. Adicionar o binário e suas bibliotecas/runtime assets ao processo de build do GEX/Pages.
6. Estender o launcher para montar APK, assets e OBB no guest e iniciar o loader.
7. Validar em sequência: boot/execução do loader, carregamento ELF, relocations, imports, android_main, framebuffer, áudio, teclado, Gamepad e encerramento.
8. Só então promover perfil NativeActivity para experimentalmente executável. JNI-heavy e jogos com Play Services/DRM continuam por jogo.

## Limites conhecidos

- android_main é um bom indicador de NativeActivity, não prova compatibilidade.
- APK com apenas classes DEX/Java, sem .so arm64, não segue este caminho.
- Exportar JNI_OnLoad ou Java_* não significa que exista um driver genérico suficiente.
- Jogos podem depender de mais .so do APK, libc++ compartilhada, bibliotecas proprietárias, Play Services, licenças online, recursos de dispositivo, sensor, rede ou APIs gráficas não implementadas.
- Jogos pesados podem ficar lentos por ARM64→WASM, virtualização de chamadas e tradução GL→WebGPU.
- O formato real de .conf/.cfg ainda será confirmado com os arquivos fornecidos pelo usuário. Até lá o conteúdo é preservado sem presumir uma gramática específica.

## Revisões e licenças

- NextOS ports Android: initdream/nextos_ports_android, commit 16690ca320116d24fef3b8a4a82878b0cef1fa61, Apache-2.0.
- GEX: BrowserPorts/stellite-gex, commit 95fb079c93bb1e46835e5fa6d807db5d01dd1491, AGPL-3.0-only.
- Preservar LICENSE, NOTICE e atribuições upstream. Qualquer fonte derivada incluída na distribuição deve carregar os avisos exigidos pela respectiva licença.
