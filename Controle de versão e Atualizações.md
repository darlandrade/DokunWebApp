# Update.: 0.6.9

## ======================

### Para fazer

* 0.6. Aprimorar esqueleto guia
* 0.6. Salvar opacidade da máscara do tilemode no localstorage, salvar configurações da grade larguraxaltura e cor, opacidade das camadas inativas

* 0.6. Adicionar opção para selecionar frames que serão animados, animações com muitos frames é bom poder selecionar alguns ao invés de rodar todos.
* 0.6. - Touch and phone support, with pinch to zoom.
* 0.6. - A different time for each frame in animations.

### Ideias
* 0.7.0 - Touch and phone: one finger draws, two fingers move and zoom. The buttons also move around to fit a small screen.

### Possible Bugs


### Feito

* 0.1.1 - Colocar as 10 primeiras cores da paleta para serem selecionadas com os números 0 à 9 e arrumar um jeito de permitir reordenar as cores arrastando elas.
* 0.1.2 - Alterar as cores para trocarem entre si, estão empurrando as outras.
* 0.1.3 - Fazer Ctrl+Z trazer frames e camadas de volta
* 0.1.4 - Adicionar um botão para limpar a paleta entre +cor e importar
* 0.1.5 - Fazer mesclagem de camadas 
* 0.1.6 - Corrigir opacidade, a layer selecionada fica com 100% e as outras com 50%
* 0.1.7 - Criado um novo seletor de cores
* 0.1.8 - Ao abrir imagem / spritesheet, e escolher Novo, ele abre com duas camadas, é pra abrir com só 1.
* 0.1.9 - Fazer o zoom focar no ponto do mouse
* 0.1.10 - Sempre que eu clico em um camada, os atalhos param de funcionar, preciso clicar em outro lugar para eles voltarem a selecionar uma ferramenta
* 0.1.11 - Criado botão para visualizar os atalhos da aplicação
* 0.1.12 - Ao clicar em Mover e clicar na imagem, ela some, só reaparece ao mover ela.
* 0.1.13 - Segurar Shift faz formas perfeitas e linhas retas/diagonais
* 0.1.14 - Agora Abrir projeto e Salvar projeto estão na mesma janela de salvar projeto que salva direto no navegador. É possível baixar um arquivo local caso queira e também carregar o mesmo.
* 0.1.15 - Adicionado botões com tamanhos fixos (pré-definidos) para alteração mais ágil de tamanho de layout.
* 0.1.16 - Correção de informação de atalhos.
* 0.1.17 - Os botões de onion skin agora chamam toggleOnionSkin() e setOnionDirection(), evitando lógica duplicada.
* 0.1.18 - O clique na camada agora chama apenas selectLayer(i), que já faz as atualizações necessárias.
* 0.1.19 - Removi as variáveis de foco obsoletas calculadas fora do evento; o tratamento do teclado consulta o foco atual durante cada tecla.
* 0.1.20 - Durante animação, toda layer visível renderiza com opacidade 100%, incluindo o primeiro frame. Quando animação para, as layers voltam ao padrão 50% para layers não ativas.
* 0.1.21 - Carregar projetos, imagens, spritesheet agora mostra uma mensagem para salvar alterações antes de abrir para evitar perder trabalhos.
* 0.1.22 - Dialogs close on Escape and backdrop clicks. Closing or interrupting an interaction clears drag, pan, space, and erase state; pointer cancellation and capture loss also reset it.
* 0.2.0 - Adicionado um botão para centralizar a imagem com opção para todas camadas e todos os quadro e camadas.
* 0.3.0 - Adicionado um botão para clonar layers para os outros frames.
* 0.3.1 - Corrigido erro que fazia as layers substituírem outras layers nos frames.
* 0.3.2 - Corrigido a seleção da varinha mágica.
* 0.3.3 - Adicionado uma máscara para melhor visualização da área selecionada.
* 0.3.4 - Adicionado uma máscara na ferramenta Seleção.
* 0.4.0 - Criado botão para alterar cores parecidas na layer.
* 0.4.1 - Adicionado opção para alterar cores em todas as layers.
* 0.5.2 - Adicionado um botão para mostrar/esconder todas as layers respeitando estado da layer ativa.
* 0.5.3 - Agora o controle de camadas das configurções controla a opacidade das layers Inativas.
* 0.5.4 - Ao abrir SpriteSheet, frames podem ser adicionados aos frames atuais.
* 0.5.5 - Adicionado uma verificação F5 para não perder trabalho.
* 0.5.6 - Alterado opção de formas preenchidas e outline, agora tem dois botões Toggle que alternam.
* 0.6.0 - Criado esqueleto guia.
* 0.6.1 - Adicionado tamanhos pré-definidos de canvas (32x32, 64x64) para importação de spritesheets.
* 0.6.2 - Ao soltar uma imagem no app ele pergunta se é  Imagem / Sprite Sheet e abre o menu correspondente.
* 0.6.3 - Adicionado posicição da ferramenta esquelo para junto das ferramentas, agora abre como menu.
* 0.6.4 - Pontos (juntas) do esqueleto agora podem ser removida com Shift + B. Direito.
* 0.6.5 - Adicionado aba "Outros" nas configurações com controle para máximo de frames configurável. Salva em LocalStorage.
* 0.6.6 - Quando Editar Pose estiver ativo, o botão do esqueleto fica em vermelho.
* 0.6.7 - Usar wheel do mouse move os frames na horizontal.
* 0.6.8 - Agora podemos escolher se queremos adicionar automaticamente à paleta as cores da imagem.
* 0.6.9 - Quando a checkbox estiver ativa, adicionar qualquer cor nova adicionada ao desenho, também na paleta, se essa cor sair do desenho, também remover da paleta.
* 0.6.10 - Botão direito agora também apaga usando as formas linhas, círculo e retângulo.
* 0.6.11 - Gifs tinham um problema que quebravam ele, corrigido.
* 0.6.12 - Antes era preciso colocar opcidade das layers em 100% para salvar imagens, agora ao salvar elas já salvam com todas as layers 100%.
* 0.6.13 - Formas não apagavam com botão direito, agora apagam.
* 0.6.14 - Agora conseguimos digitar a cor (HEX), antes só era possível selecionar.
* 0.6.15 - GIF perguntam antes de abrir.
* 0.6.16 - Projeto salvo em arquivo se lembra do esqueleto.
* 0.6.17 - Fechar uma aba mostra um aviso se o trabalho não tiver sido salvo.
* 0.6.18 - Ctrl+Z ao digitar em campos de texto não mais apagam o desenho.
* 0.6.19 - Delete não apaga mais conteúdo "Travado" das camadas
* 0.6.20 - Imagens muito grandes (acima de 512x512) são recusadas. Ainda podem ser importadas se escolher cortá-las.
* 0.6.21 - Auto-Save: marque para fazer uma cópia automática, se navegador quebrar, trabalho fica salvo.
* 0.6.22 - Tamanho do PNG pode ser salvo em tamanho maior (1x, 4x ou 8x). Escolha em Configurações > Outros
* 0.6.23 - Mais uma opção para Redo Ctrl+Shift+Z


### BUG FIXES
* #newBtn agora abre um caminho relativo, abrindo uma nova Aba.
* Link quebrado <lin rel=""ap="apple-touch-icon" href="img/icon.png"> trocado para <link rel="apple-touch-icon" href="img/icon.png">.
* Duplicate / Conflicting Event Listeners (app.js):

    .anchor-option click listeners are attached twice (once inside the IIFE around line 183 and again at the bottom of the file).

    canvas has two pointerup listeners: one re-renders the cursor preview, and a second commits move/select/shape/stroke operations and calls storeActive()/renderComposite().

    keydown has two separate document.addEventListener('keydown', ...) handlers (one for shortcuts/navigation and a second intercepting F5 / Ctrl+R / Cmd+R).
* Redeclaration / Undeclared Variables in app.js:
    var skel = ... is declared below renderComposite() (which already calls drawSkeleton(...)), relying on hoisting.

    updateOnionDirectionButton() is called before its function declaration (hoisted as a function declaration, though split across lines).

## ======================

### Para pensar



adjustColorBrightness - Talvez melhorar convertendo para HSL ajustando lumnosidade (l), ou manter um clean float/rounded step, evita mudanças mínimas de saturação em cores próximas de neutra.



Clear / Fill / Crop Canvas Actions

Clear (Limpar camada): Clears only activeLayer on activeFrame (pushing pushUndo() first so Ctrl+Z works), rather than wiping all layers or the whole frame.

Crop (Cortar transparência / Trim): Finds the bounding box of non-transparent pixels across frames/layers and resizes the canvas to fit just the artwork, which saves a lot of manual math when sprites end up off-center.

Per-Frame Duration / Delay

Right now, playback and GIF export both read from a single global #fps slider (1–60 FPS), and gifBytes() converts currentFps() into a single delay value for every frame (Math.max(1, Math.round(100 / fps))).

Why per-frame duration matters in sprite animation:

Pauses and impacts: A walk cycle or attack animation often looks much better if an idle/anticipation frame holds for 200–400 ms while fast motion frames last 60–100 ms.


Project format compatibility (version: 2): Whenever you add new fields to .dukonpixl or localStorage projects (like per-frame duration or shared layer settings), keep sensible defaults when loading older saves so existing files never break.

Unsaved changes guard: Before opening another local/file project or importing a sprite sheet/image in replace mode, a quick check or undo safety net prevents accidental work loss.

Pointer \& modal edge cases: Make sure any modal or popover you add closes cleanly on Escape and backdrop click, and doesn't leave spaceDown, panning, or strokeErase stuck if focus shifts mid-drag.

# =================
Why a "Guide-Only" Skeleton Works So Well
Zero pixel degradation: Because it doesn't rotate or stretch ImageData, we don't get jaggies, blur, or anti-aliasing artifacts on small sprites.

Fits the existing canvas layer stack: You can draw it on a dedicated overlay/guide layer or canvas (similar to how gridOverlay and onion skin sit over/under the active layer) without polluting exported PNGs, sprite sheets.

Great with Onion Skin: Positioning a joint/bone guide on Frame 2 while seeing Frame 1's onion skin gives you a clear target silhouette to draw around by hand.

Practical Ways to Build It Simply
Simple joint nodes + bones: Store a lightweight list of joints { id, x, y, parentId } (in canvas pixel coordinates) for the active frame (or copied when duplicating/adding frames), rendered as crisp lines + small joint circles on an overlay canvas that never gets exported.

Drag joints to pose, then draw: Let the user toggle "Show skeleton" / "Edit pose", drag joint points around, and switch back to Pencil/Line/etc. to draw around the guide.

Optional "Copy pose from previous frame": Huge time-saver for walk/idle/attack cycles so you just nudge a couple of joints per frame.

# ============
