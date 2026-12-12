(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const canvas = $('#canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{if(e.button===2)strokeErase=true},true);
  canvas.addEventListener('pointerup',()=>setTimeout(()=>{strokeErase=false}));
  const composite = $('#composite'), comp = composite.getContext('2d');
  const tilePreview=$('#tilePreview'),tileCtx=tilePreview.getContext('2d');
  const overlay = $('#overlay'), over = overlay.getContext('2d');
  const selectionMask=$('#selectionMask'),selectionMaskCtx=selectionMask.getContext('2d');
  const shapePreview = $('#shapePreview'), preview = shapePreview.getContext('2d');
  const gridOverlay = $('#gridOverlay'), gridCtx = gridOverlay.getContext('2d');
  const gridPattern = $('#gridPattern');
  const cursorPreview = $('#cursorPreview'), cursorCtx = cursorPreview.getContext('2d');
  const wrap = $('.canvas-wrap'), stage = $('#stage');
  const navigatorCanvas=$('#navigatorCanvas'),navigatorCtx=navigatorCanvas.getContext('2d');
  let navigatorView=null,navigatorDrag=null;
  //let paletteValues = ['#a7f36b','#78d64a','#f1cf69','#f38b5f','#ed6785','#c28be9','#7a9cf2','#65d1cf','#f4f0df','#b4bac4','#626875','#30333a','#17191d','#ffffff','#bf6a43','#6b8c53'];
  let paletteValues = ['#000000', ];
  function renderPalette(){const host=$('#palette');host.innerHTML='';paletteValues.forEach((color,i)=>{const b=document.createElement('button');b.style.background=color;b.dataset.index=i;b.draggable=true;if(i<9){b.dataset.shortcut=String(i+1);b.title=`${color} · tecla ${i+1} para selecionar · arraste para trocar · botão direito para remover`}else b.title=`${color} · arraste para trocar · botão direito para remover`;b.onclick=()=>setPrimaryColor(color);b.oncontextmenu = e => {
  e.preventDefault();
  const removedColor = paletteValues[Number(b.dataset.index)];
  paletteValues.splice(Number(b.dataset.index), 1);
  if (removedColor) {
    autoAddedPaletteColors = autoAddedPaletteColors.filter(c => c !== removedColor);
  }
  renderPalette();
  };b.ondragstart=e=>{e.dataTransfer.setData('text/plain',b.dataset.index);e.dataTransfer.effectAllowed='move'};b.ondragover=e=>{e.preventDefault();b.classList.add('drag-over')};b.ondragleave=()=>b.classList.remove('drag-over');b.ondrop=e=>{e.preventDefault();b.classList.remove('drag-over');const from=Number(e.dataTransfer.getData('text/plain')),to=Number(b.dataset.index);if(!Number.isInteger(from)||from===to||from<0||from>=paletteValues.length||to<0||to>=paletteValues.length)return;[paletteValues[from],paletteValues[to]]=[paletteValues[to],paletteValues[from]];renderPalette()};host.append(b)})}
  renderPalette();
  const skel = { show: false, edit: false, selected: null, drag: null }; // change to var "var" if const bring any problem
  let layers = [{name:'Camada 1', visible:true, opacity:1,locked:false}];
  let frames = [{layers:layers.map(()=>newLayerImage()),meta:layers}], activeFrame = 0, activeLayer = 0;
  let tool = 'pencil', drawing = false, start = null, last = null, shapeEnd = null, zoom = 8, playback = null, playbackTick = null, playbackDirection = 1, pingPong = false, onion = false, onionDirection = 'previous', strokePath = [], pixelPerfectStroke = false, gridOn = false, tileMode = false, tileMaskOpacity = .3, mirrorMode = 'none';
  let undo = [], redo = [], selection = null, selectionClipboard = null, moveOrigin = null, moveGhost = null, moveGhostBounds = null, moveBaseImage = null, moveStarted = false, panX = 0, panY = 0, panning = false, panPoint = null, spaceDown = false;
  let strokeErase=false;
  let previousTool=null;
  let inactiveLayerOpacity = 0.5;
  let currentLocalProjectId=null,selectedLocalProjectId=null,lastSavedProjectSnapshot=null,activeCanvasPointerId=null,activeNavigatorPointerId=null;
  function cancelPointerGesture(){const hadGesture=drawing||panning||!!moveBaseImage;if(moveBaseImage)ctx.putImageData(moveBaseImage,0,0);else if(drawing)ctx.putImageData(activeImage(),0,0);
    drawing=false;panning=false;panPoint=null;spaceDown=false;strokeErase=false;pixelPerfectStroke=false;strokePath=[];stage.classList.remove('panning');preview.clearRect(0,0,canvas.width,canvas.height);cursorCtx.clearRect(0,0,canvas.width,canvas.height);
    moveOrigin=null;moveGhost=null;moveGhostBounds=null;moveBaseImage=null;moveStarted=false;navigatorDrag=null;
    [[canvas,activeCanvasPointerId],[navigatorCanvas,activeNavigatorPointerId]].forEach(([element,pointerId])=>{if(pointerId!==null&&element.hasPointerCapture(pointerId)){try{element.releasePointerCapture(pointerId)}catch{}}});activeCanvasPointerId=activeNavigatorPointerId=null;
    if(hadGesture){renderComposite();drawSelection()}
  }
  function newLayerImage(w=canvas.width,h=canvas.height){return new ImageData(w,h)}
  function newFrame(copyMeta=true){return {layers:layers.map(()=>newLayerImage()),meta:copyMeta?layers.map(l=>({...l})):[]}}
  function activeImage(){return frames[activeFrame].layers[activeLayer]}
  function storeActive(){frames[activeFrame].layers[activeLayer]=ctx.getImageData(0,0,canvas.width,canvas.height)}
  function expandDocumentToFit(width,height){const nextWidth=Math.max(canvas.width,width),nextHeight=Math.max(canvas.height,height);if(nextWidth===canvas.width&&nextHeight===canvas.height)return false;storeActive();frames.forEach(frame=>{frame.layers=frame.layers.map(source=>{const expanded=new ImageData(nextWidth,nextHeight),copyWidth=Math.min(source.width,nextWidth)*4,copyHeight=Math.min(source.height,nextHeight);for(let y=0;y<copyHeight;y++)expanded.data.set(source.data.subarray(y*source.width*4,y*source.width*4+copyWidth),y*nextWidth*4);return expanded})});canvas.width=composite.width=nextWidth;canvas.height=composite.height=nextHeight;$('#widthInput').value=nextWidth;$('#heightInput').value=nextHeight;syncResizeState();ctx.putImageData(activeImage(),0,0);renderComposite();return true}
  function fitImageData(source,width,height){const fitted=new ImageData(width,height),copyWidth=Math.min(source.width,width)*4,copyHeight=Math.min(source.height,height);for(let y=0;y<copyHeight;y++)fitted.data.set(source.data.subarray(y*source.width*4,y*source.width*4+copyWidth),y*width*4);return fitted}
  function captureStructure(){storeActive();return {frames:frames.map(frame=>({meta:frame.meta.map(layer=>({...layer})),layers:frame.layers.slice(),skeleton:copyPose(frame.skeleton)})),activeFrame,activeLayer,width:canvas.width,height:canvas.height}}
  function pushStructureUndo(){undo.push({kind:'structure',state:captureStructure()});if(undo.length>50)undo.shift();redo=[]}
  function pushUndo(){storeActive();undo.push({kind:'image',frameIndex:activeFrame,layerIndex:activeLayer,image:activeImage()});if(undo.length>50)undo.shift();redo=[]}
  function centerLayerImage(image){const width=image.width,height=image.height,data=image.data;let left=width,top=height,right=-1,bottom=-1;for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y}if(right<left||bottom<top)return null;const offsetX=Math.round((width-(right-left+1))/2)-left,offsetY=Math.round((height-(bottom-top+1))/2)-top;if(offsetX===0&&offsetY===0)return null;const centered=new ImageData(width,height),startX=Math.max(0,-offsetX),endX=Math.min(width,width-offsetX),copyWidth=endX-startX;if(copyWidth<=0)return centered;for(let y=0;y<height;y++){const targetY=y+offsetY;if(targetY<0||targetY>=height)continue;const sourceStart=(y*width+startX)*4,targetStart=(targetY*width+startX+offsetX)*4;centered.data.set(data.subarray(sourceStart,sourceStart+copyWidth*4),targetStart)}return centered;}
  function alignImageToCenter(scope){const targets=[];if(scope==='allFrames')frames.forEach((frame,frameIndex)=>frame.layers.forEach((_,layerIndex)=>targets.push({frameIndex,layerIndex})));else if(scope==='allLayers')frames[activeFrame].layers.forEach((_,layerIndex)=>targets.push({frameIndex:activeFrame,layerIndex}));else targets.push({frameIndex:activeFrame,layerIndex:activeLayer});const changes=targets.map(target=>({...target,image:centerLayerImage(frames[target.frameIndex].layers[target.layerIndex])})).filter(target=>target.image);if(!changes.length)return;if(scope==='active')pushUndo();else pushStructureUndo();changes.forEach(({frameIndex,layerIndex,image})=>{frames[frameIndex].layers[layerIndex]=image});layers=frames[activeFrame].meta;ctx.putImageData(activeImage(),0,0);renderComposite();renderFrames();}
  function restoreStructure(state){frames=state.frames.map(frame=>({meta:frame.meta.map(layer=>({...layer})),layers:frame.layers.slice(),skeleton:copyPose(frame.skeleton)}));canvas.width=composite.width=state.width;canvas.height=composite.height=state.height;activeFrame=Math.max(0,Math.min(state.activeFrame,frames.length-1));layers=frames[activeFrame].meta;activeLayer=Math.max(0,Math.min(state.activeLayer,layers.length-1));ctx.putImageData(activeImage(),0,0);$('#widthInput').value=canvas.width;$('#heightInput').value=canvas.height;selection=null;drawSelection();setZoom(zoom);renderLayers();renderComposite();renderFrames()}
  function restoreHistoryEntry(entry,opposite){if(entry.kind==='structure'){opposite.push({kind:'structure',state:captureStructure()});restoreStructure(entry.state);return}storeActive();const {frameIndex,layerIndex}=entry;opposite.push({kind:'image',frameIndex,layerIndex,image:frames[frameIndex].layers[layerIndex]});activeFrame=frameIndex;layers=frames[activeFrame].meta;activeLayer=Math.min(layerIndex,layers.length-1);frames[frameIndex].layers[layerIndex]=entry.image;ctx.putImageData(activeImage(),0,0);selection=null;drawSelection();renderLayers();renderComposite();renderFrames()}
  function frameCanvas(index){const out=document.createElement('canvas');out.width=canvas.width;out.height=canvas.height;const c=out.getContext('2d'),meta=frames[index].meta;for(let i=frames[index].layers.length-1;i>=0;i--){if(!meta[i]?.visible)continue;const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;temp.getContext('2d').putImageData(frames[index].layers[i],0,0);c.globalAlpha=1;c.drawImage(temp,0,0)}c.globalAlpha=1;return out}
  function renderComposite(frame=activeFrame,includeOnion=true,fullLayerOpacity=false){composite.width=canvas.width;composite.height=canvas.height;overlay.width=canvas.width;overlay.height=canvas.height;comp.clearRect(0,0,canvas.width,canvas.height);over.clearRect(0,0,canvas.width,canvas.height);const onionFrame=activeFrame+(onionDirection==='previous'?-1:1);if(includeOnion&&onion&&frame===activeFrame&&onionFrame>=0&&onionFrame<frames.length){const ghost=frameCanvas(onionFrame),tint=document.createElement('canvas');tint.width=canvas.width;tint.height=canvas.height;const tc=tint.getContext('2d');tc.drawImage(ghost,0,0);tc.globalCompositeOperation='source-in';tc.fillStyle=onionDirection==='previous'?'#751179':'#08751a';tc.fillRect(0,0,tint.width,tint.height);comp.globalAlpha=.5;comp.drawImage(tint,0,0);comp.globalAlpha=1}const editing=includeOnion&&frame===activeFrame;const frameMeta=frames[frame].meta;for(let i=frames[frame].layers.length-1;i>=0;i--){if(editing&&i<=activeLayer)continue;if(!frameMeta[i]?.visible)continue;const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;temp.getContext('2d').putImageData(frames[frame].layers[i],0,0);comp.globalAlpha=fullLayerOpacity?1:frameMeta[i].opacity;comp.drawImage(temp,0,0)}comp.globalAlpha=1;if(editing){for(let i=activeLayer-1;i>=0;i--){if(!frameMeta[i]?.visible)continue;const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;temp.getContext('2d').putImageData(frames[frame].layers[i],0,0);over.globalAlpha=frameMeta[i].opacity;over.drawImage(temp,0,0)}over.globalAlpha=1;canvas.style.opacity=frameMeta[activeLayer].opacity;canvas.style.visibility=frameMeta[activeLayer].visible?'visible':'hidden';overlay.style.visibility='visible'}else overlay.style.visibility='hidden';drawNavigator();drawTileModePreview();drawSkeleton(frame,includeOnion);}
  function toggleOnionSkin() {onion = !onion;  const btn = $('#onionBtn');if (btn) btn.style.color = onion ? 'var(--green)' : '';renderComposite();}
  function setOnionDirection(direction) {if (direction !== 'previous' && direction !== 'next') return;onionDirection = direction;updateOnionDirectionButton();renderComposite();}
  function renderFrames(){const host=$('#frames');host.innerHTML='';frames.forEach((f,i)=>{const b=document.createElement('button');b.className='frame'+(i===activeFrame?' active':'');b.innerHTML=`<canvas width="${canvas.width}" height="${canvas.height}"></canvas><span>Quadro ${String(i+1).padStart(2,'0')}</span>`;const fc=b.querySelector('canvas'),fx=fc.getContext('2d');for(let j=f.layers.length-1;j>=0;j--){const meta=f.meta[j];if(!meta?.visible)continue;const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;temp.getContext('2d').putImageData(f.layers[j],0,0);fx.globalAlpha=meta.opacity;fx.drawImage(temp,0,0)}fx.globalAlpha=1;b.onclick=()=>selectFrame(i);host.append(b)});updateDimensions()}
  function selectLayer(i) {if (i < 0 || i >= layers.length) return;storeActive();activeLayer = i;applyActiveLayerOpacity();ctx.putImageData(activeImage(), 0, 0);syncInactiveOpacityUi();renderLayers();renderComposite();}
  function selectFrame(i){storeActive();activeFrame=i;layers=frames[i].meta;activeLayer=Math.min(activeLayer,layers.length-1);applyActiveLayerOpacity();ctx.putImageData(activeImage(),0,0);selection=null;renderLayers();renderComposite();renderFrames(); const frameEl = $('#frames')?.children[i];frameEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });}
  function renderLayers() {const host = $('#layers');host.innerHTML = '';layers.forEach((l, i) => {const row = document.createElement('div');row.className = 'layer' + (i === activeLayer ? ' active' : '') + (l.locked ? ' locked' : '');row.innerHTML = `<input class="layer-visible" type="checkbox" ${l.visible ? 'checked' : ''} aria-label="Mostrar camada"><div class="layer-thumb"></div><span class="layer-name" title="Duplo clique para renomear"></span><button class="layer-lock" title="${l.locked ? 'Desbloquear' : 'Bloquear'} camada" aria-label="${l.locked ? 'Desbloquear' : 'Bloquear'} camada">${l.locked ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>'}</button><button class="layer-delete" title="Excluir camada" aria-label="Excluir camada"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6m4-6v6"/></svg></button>`;
    row.querySelector('.layer-name').textContent = l.name;
    row.querySelector('.layer-visible').onchange = e => {l.visible = e.target.checked;renderComposite();renderFrames();};
    row.querySelector('.layer-lock').onclick = e => {e.stopPropagation();l.locked = !l.locked;renderLayers();};
    row.querySelector('.layer-name').ondblclick = e => {e.stopPropagation();const name = prompt('Nome da camada:', l.name);if (name?.trim()) {l.name = name.trim();renderLayers();}};
    row.querySelector('.layer-delete').onclick = e => {e.stopPropagation();if (layers.length === 1) return;pushStructureUndo();layers.splice(i, 1);frames[activeFrame].layers.splice(i, 1);activeLayer = Math.min(activeLayer, layers.length - 1);      applyActiveLayerOpacity();ctx.putImageData(activeImage(), 0, 0);      renderLayers();renderComposite();renderFrames();};
    row.onclick = e => {if (e.target.closest('button,input')) return;selectLayer(i);};host.append(row);});$('#layerCount').textContent = layers.length;syncInactiveOpacityUi();}
  function updateDimensions(){document.querySelector('.file-name .muted').textContent=`· ${canvas.width} × ${canvas.height} px`;document.querySelector('.statusbar span:last-child').textContent=`${canvas.width} × ${canvas.height} px`;shapePreview.width=gridOverlay.width=cursorPreview.width=canvas.width;shapePreview.height=gridOverlay.height=cursorPreview.height=canvas.height;drawGrid();updateColorSwatches();syncFpsDisplay();syncResizeState()}
  function currentFps(){return Math.max(1,Math.min(60,+$('#fps').value||8))}
  function syncFpsDisplay(){$('#fpsValue').textContent=currentFps()}
  function refreshFps(){syncFpsDisplay();if(playback!==null){clearTimeout(playback);playback=setTimeout(playbackTick,1000/currentFps())}}$('#fps').addEventListener('input',refreshFps);
  function setZoom(value){zoom=Math.max(2,Math.min(20,value));wrap.style.width=`${canvas.width*zoom}px`;wrap.style.height=`${canvas.height*zoom}px`;$('#zoomLabel').textContent=`${zoom*100}%`;drawGrid();drawNavigator();drawTileModePreview()}
  function setZoomAt(value,clientX,clientY){const nextZoom=Math.max(2,Math.min(20,value));if(nextZoom===zoom)return;const before=canvas.getBoundingClientRect(),pixelX=(clientX-before.left)/(before.width/canvas.width),pixelY=(clientY-before.top)/(before.height/canvas.height);setZoom(nextZoom);const after=canvas.getBoundingClientRect();panX+=clientX-(after.left+pixelX*(after.width/canvas.width));panY+=clientY-(after.top+pixelY*(after.height/canvas.height));wrap.style.transform=`translate(${panX}px,${panY}px)`;drawGrid();drawNavigator();drawTileModePreview()}
  function drawTileModePreview(){tilePreview.style.display=tileMode?'block':'none';if(!tileMode)return;const width=canvas.width*3,height=canvas.height*3;if(tilePreview.width!==width)tilePreview.width=width;if(tilePreview.height!==height)tilePreview.height=height;tileCtx.clearRect(0,0,width,height);for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){const x=(col+1)*canvas.width,y=(row+1)*canvas.height;tileCtx.globalAlpha=1;tileCtx.drawImage(composite,x,y);if(canvas.style.visibility!=='hidden'){tileCtx.globalAlpha=Number(canvas.style.opacity)||1;tileCtx.drawImage(canvas,x,y)}tileCtx.globalAlpha=1;tileCtx.drawImage(shapePreview,x,y);if(overlay.style.visibility!=='hidden')tileCtx.drawImage(overlay,x,y);if((col!==0||row!==0)&&tileMaskOpacity>0){tileCtx.fillStyle=`rgba(0,0,0,${tileMaskOpacity})`;tileCtx.fillRect(x,y,canvas.width,canvas.height)}}tileCtx.globalAlpha=1}
  function drawNavigator(){if(!navigatorCtx)return;const w=navigatorCanvas.width,h=navigatorCanvas.height,scale=Math.min((w-16)/canvas.width,(h-16)/canvas.height),drawW=canvas.width*scale,drawH=canvas.height*scale,x=(w-drawW)/2,y=(h-drawH)/2; navigatorCtx.clearRect(0,0,w,h);navigatorCtx.fillStyle='#272a30';navigatorCtx.fillRect(0,0,w,h);const check=Math.max(2,Math.min(8,Math.round(scale*4)));for(let cy=0;cy<drawH;cy+=check)for(let cx=0;cx<drawW;cx+=check){navigatorCtx.fillStyle=((Math.floor(cx/check)+Math.floor(cy/check))&1)?'#96999e':'#c4c6c8';navigatorCtx.fillRect(x+cx,y+cy,Math.min(check,drawW-cx),Math.min(check,drawH-cy))}navigatorCtx.imageSmoothingEnabled=false;navigatorCtx.globalAlpha=1;navigatorCtx.drawImage(composite,x,y,drawW,drawH);if(canvas.style.visibility!=='hidden'){navigatorCtx.globalAlpha=Number(canvas.style.opacity)||1;navigatorCtx.drawImage(canvas,x,y,drawW,drawH);navigatorCtx.globalAlpha=1}if(overlay.style.visibility!=='hidden')navigatorCtx.drawImage(overlay,x,y,drawW,drawH);const stageRect=stage.getBoundingClientRect(),artRect=canvas.getBoundingClientRect(),screenScaleX=artRect.width/canvas.width,screenScaleY=artRect.height/canvas.height,visibleLeft=Math.max(stageRect.left,artRect.left),visibleTop=Math.max(stageRect.top,artRect.top),visibleRight=Math.min(stageRect.right,artRect.right),visibleBottom=Math.min(stageRect.bottom,artRect.bottom),artLeft=Math.max(0,Math.min(canvas.width,(visibleLeft-artRect.left)/screenScaleX)),artTop=Math.max(0,Math.min(canvas.height,(visibleTop-artRect.top)/screenScaleY)),artRight=Math.max(artLeft,Math.min(canvas.width,(visibleRight-artRect.left)/screenScaleX)),artBottom=Math.max(artTop,Math.min(canvas.height,(visibleBottom-artRect.top)/screenScaleY)),vx=x+artLeft*scale,vy=y+artTop*scale,vw=(artRight-artLeft)*scale,vh=(artBottom-artTop)*scale;navigatorView={x,y,scale,screenScaleX,screenScaleY,viewport:{x:vx,y:vy,w:vw,h:vh}};navigatorCtx.fillStyle='rgba(167,243,107,.13)';navigatorCtx.fillRect(vx,vy,vw,vh);navigatorCtx.strokeStyle='#a7f36b';navigatorCtx.lineWidth=2;navigatorCtx.strokeRect(vx+1,vy+1,Math.max(0,vw-2),Math.max(0,vh-2));$('#navigatorDimensions').textContent=`${canvas.width} × ${canvas.height}`}
  function navigatorPoint(e){const r=navigatorCanvas.getBoundingClientRect();return{x:(e.clientX-r.left)*navigatorCanvas.width/r.width,y:(e.clientY-r.top)*navigatorCanvas.height/r.height}}
  function applyNavigatorPan(){wrap.style.transform=`translate(${panX}px,${panY}px)`;drawNavigator()}
    navigatorCanvas.addEventListener('pointerdown',e=>{e.preventDefault();activeNavigatorPointerId=e.pointerId;navigatorCanvas.setPointerCapture(e.pointerId);let p=navigatorPoint(e),v=navigatorView;if(!v)return;const r=v.viewport,inside=p.x>=r.x&&p.x<=r.x+r.w&&p.y>=r.y&&p.y<=r.y+r.h;if(!inside){const stageRect=stage.getBoundingClientRect(),artRect=canvas.getBoundingClientRect(),artX=Math.max(0,Math.min(canvas.width,(p.x-v.x)/v.scale)),artY=Math.max(0,Math.min(canvas.height,(p.y-v.y)/v.scale));panX+=stageRect.left+stageRect.width/2-(artRect.left+artX*v.screenScaleX);panY+=stageRect.top+stageRect.height/2-(artRect.top+artY*v.screenScaleY);applyNavigatorPan()}navigatorDrag={x:p.x,y:p.y,panX,panY,scale:v.scale,screenScaleX:v.screenScaleX,screenScaleY:v.screenScaleY}});
    navigatorCanvas.addEventListener('pointermove',e=>{if(!navigatorDrag)return;const p=navigatorPoint(e);panX=navigatorDrag.panX-(p.x-navigatorDrag.x)/navigatorDrag.scale*navigatorDrag.screenScaleX;panY=navigatorDrag.panY-(p.y-navigatorDrag.y)/navigatorDrag.scale*navigatorDrag.screenScaleY;applyNavigatorPan()});
    navigatorCanvas.addEventListener('pointerup',()=>{navigatorDrag=null;activeNavigatorPointerId=null});navigatorCanvas.addEventListener('pointercancel',cancelPointerGesture);navigatorCanvas.addEventListener('lostpointercapture',cancelPointerGesture);
    stage.addEventListener('pointermove',()=>{drawNavigator();drawTileModePreview()});stage.addEventListener('pointerdown',()=>{drawNavigator();drawTileModePreview()});stage.addEventListener('pointerup',()=>{drawNavigator();drawTileModePreview()});window.addEventListener('resize',()=>{drawNavigator();drawTileModePreview()});
  function drawGrid(){gridOverlay.width=canvas.width;gridOverlay.height=canvas.height;gridCtx.clearRect(0,0,canvas.width,canvas.height);const visible=gridOn&&zoom>=2;gridPattern.style.display=visible?'block':'none';if(visible){const cellW=Math.max(1,+$('#gridWidth').value||1),cellH=Math.max(1,+$('#gridHeight').value||1),rect=canvas.getBoundingClientRect(),stepX=rect.width/canvas.width*cellW,stepY=rect.height/canvas.height*cellH,color=$('#gridColor').value,rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(',');gridPattern.style.backgroundSize=`${stepX}px ${stepY}px`;gridPattern.style.backgroundImage=`linear-gradient(to right, rgba(${rgb},.82) 1px, transparent 1px),linear-gradient(to bottom, rgba(${rgb},.82) 1px, transparent 1px)`}if(mirrorMode!=='none'){gridCtx.beginPath();gridCtx.strokeStyle='rgba(167,243,107,.9)';gridCtx.lineWidth=Math.max(.08,1/zoom);if(mirrorMode==='h'||mirrorMode==='both'){gridCtx.moveTo(canvas.width/2,0);gridCtx.lineTo(canvas.width/2,canvas.height)}if(mirrorMode==='v'||mirrorMode==='both'){gridCtx.moveTo(0,canvas.height/2);gridCtx.lineTo(canvas.width,canvas.height/2)}gridCtx.stroke()}}
  const toolIcons={pencil:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 4.2-1 10.9-10.9a2.1 2.1 0 0 0-3-3L5.2 16 4 20Z"/><path d="m14.8 6.2 3 3M4 20l4-1"/></svg>',eraser:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 17-3-3a2 2 0 0 1 0-2.8l7.2-7.3a2 2 0 0 1 2.9 0l6 6a2 2 0 0 1 0 2.9L15 19H9l-2-2Z"/><path d="m8 8 8 8M9 19h11"/></svg>',fill:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 8-8 8 8-8 8-8-8Z"/><path d="m12 4 8 8M4 12h16"/><path d="M19 18c0 1.1-.9 2-2 2s-2-.9-2-2 2-3.2 2-3.2 2 2.1 2 3.2Z"/></svg>',smartFill:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M4 13h8v7H4z"/><path d="M16 3v5M13.5 5.5h5M17 12v3M15.5 13.5h3"/></svg>',line:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5"/><path d="M5 16v3h3M16 5h3v3"/></svg>',rectangle:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="1"/></svg>',circle:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>',picker:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M5 19l3.5-.7L20 6.8 17.2 4 5.7 15.5 5 19Z"/><path d="m13 7 4 4"/></svg>',select:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H5v3M16 4h3v3M19 16v3h-3M5 16v3h3" stroke-dasharray="2 2"/><path d="M9 9h6v6H9z"/></svg>',move:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 9 6h2v5H6V9l-3 3 3 3v-2h5v5H9l3 3 3-3h-2v-5h5v2l3-3-3-3v2h-5V6h2l-3-3Z"/></svg>',magic:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 20 11.5-11.5 4 4L8 24" transform="translate(0 -2)"/><path d="m16 3 .7 2.3L19 6l-2.3.7L16 9l-.7-2.3L13 6l2.3-.7L16 3ZM6 3l.5 1.5L8 5l-1.5.5L6 7l-.5-1.5L4 5l1.5-.5L6 3Z"/></svg>'};
  function setTool(name){if(name!==tool)previousTool=tool;tool=name;$$('.tool').forEach(b=>b.classList.toggle('active',b.dataset.tool===name));$('#toolName').textContent=$(`.tool[data-tool="${name}"] span`).textContent;$('.context-icon').innerHTML=toolIcons[name];syncShapeFillUi()}
  let fillShapes = false;
  const shapeFillToggle = $('#shapeFillToggle');
  const shapeFillButtons = $$('[data-shape-fill]');
  const shapeFillIcons = {
    outline: {
      rectangle: '<rect x="4" y="5" width="16" height="14" rx="1.5"/>',
      circle: '<circle cx="12" cy="12" r="7.5"/>',
    },
    fill: {
      rectangle: '<rect x="4" y="5" width="16" height="14" rx="1.5" fill="currentColor" stroke="none"/>',
      circle: '<circle cx="12" cy="12" r="7.5" fill="currentColor" stroke="none"/>',
    },
  };
  function syncShapeFillUi() {
    const isShapeTool = tool === 'rectangle' || tool === 'circle';
    if (shapeFillToggle) shapeFillToggle.hidden = !isShapeTool;
    if (!isShapeTool) return;

    const kind = tool === 'circle' ? 'circle' : 'rectangle';
    const outlineBtn = $('#shapeModeOutline');
    const fillBtn = $('#shapeModeFill');
    if (outlineBtn) outlineBtn.querySelector('svg').innerHTML = shapeFillIcons.outline[kind];
    if (fillBtn) fillBtn.querySelector('svg').innerHTML = shapeFillIcons.fill[kind];

    shapeFillButtons.forEach(btn => {
      const active = (btn.dataset.shapeFill === 'true') === fillShapes;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  shapeFillButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      fillShapes = btn.dataset.shapeFill === 'true';
      syncShapeFillUi();
      if (drawing && ['rectangle', 'circle'].includes(tool)) {
        renderShapePreview(shapeEnd || start);
      }
    });
  });
  function point(e){const r=canvas.getBoundingClientRect();return{x:Math.max(0,Math.min(canvas.width-1,Math.floor((e.clientX-r.left)/r.width*canvas.width))),y:Math.max(0,Math.min(canvas.height-1,Math.floor((e.clientY-r.top)/r.height*canvas.height)))}}
  function drawCursorPreview(p){cursorPreview.width=canvas.width;cursorPreview.height=canvas.height;cursorCtx.clearRect(0,0,canvas.width,canvas.height);if(!['pencil','eraser'].includes(tool)||layers[activeLayer].locked)return;const n=+$('#brushSize').value,offset=Math.floor((n-1)/2),color=tool==='eraser'?'#ff6b6b':$('#primaryColor').value;cursorCtx.fillStyle=color;cursorCtx.globalAlpha=.42;for(const [x,y] of mirroredPoints(p.x,p.y)){const left=x-offset,top=y-offset;cursorCtx.fillRect(left,top,n,n);cursorCtx.globalAlpha=.95;cursorCtx.strokeStyle='#111316';cursorCtx.lineWidth=Math.min(.2,.8/zoom);cursorCtx.strokeRect(left,top,n,n);cursorCtx.globalAlpha=.42}cursorCtx.globalAlpha=1}
  function clearCursorPreview(){cursorCtx.clearRect(0,0,cursorPreview.width,cursorPreview.height)}
  function hexRgb(hex){return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16),255]}
  function isSelected(x,y){if(!selection)return true;if(selection.rect){const [x0,y0,x1,y1]=selection.rect;return x>=x0&&x<=x1&&y>=y0&&y<=y1}return !selection.mask||selection.mask.has(y*canvas.width+x)}
  function mirroredPoints(x,y){const pts=[[x,y]],mx=canvas.width-1-x,my=canvas.height-1-y;if(mirrorMode==='h')pts.push([mx,y]);if(mirrorMode==='v')pts.push([x,my]);if(mirrorMode==='both')pts.push([mx,y],[x,my],[mx,my]);return [...new Map(pts.map(([a,b])=>[`${a},${b}`,[a,b]])).values()]}
  function paint(x,y,color=$('#primaryColor').value){if(!isSelected(x,y))return;if(strokeErase){erase(x,y);return}const n=+$('#brushSize').value;ctx.fillStyle=color;for(const [px,py] of mirroredPoints(x,y))if(isSelected(px,py))ctx.fillRect(px-Math.floor((n-1)/2),py-Math.floor((n-1)/2),n,n)}
  function erase(x,y){if(!isSelected(x,y))return;const n=+$('#brushSize').value;for(const [px,py] of mirroredPoints(x,y))if(isSelected(px,py))ctx.clearRect(px-Math.floor((n-1)/2),py-Math.floor((n-1)/2),n,n)}
  function drawLine(x0,y0,x1,y1,color,collect=false,previewOnly=false){color=$('#primaryColor').value;let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,err=dx+dy;while(true){if(!previewOnly)paint(x0,y0,color);if(collect&&(strokePath.length===0||strokePath.at(-1).x!==x0||strokePath.at(-1).y!==y0))strokePath.push({x:x0,y:y0});if(x0===x1&&y0===y1)break;const e=2*err;if(e>=dy){err+=dy;x0+=sx}if(e<=dx){err+=dx;y0+=sy}}}
  function eraseLine(x0,y0,x1,y1){let dx=Math.abs(x1-x0),sx=x0<x1?1:-1,dy=-Math.abs(y1-y0),sy=y0<y1?1:-1,err=dx+dy;while(true){erase(x0,y0);if(x0===x1&&y0===y1)break;const e=2*err;if(e>=dy){err+=dy;x0+=sx}if(e<=dx){err+=dx;y0+=sy}}}
  function fill(x,y){if(!isSelected(x,y))return;const im=ctx.getImageData(0,0,canvas.width,canvas.height),d=im.data,w=canvas.width,h=canvas.height,first=(y*w+x)*4,target=[...d.slice(first,first+4)],replacement=strokeErase?[0,0,0,0]:hexRgb($('#primaryColor').value);if(target.every((v,i)=>v===replacement[i]))return;const stack=[x+y*w];while(stack.length){const i=stack.pop(),p=i*4,px=i%w,py=(i/w)|0;if(i<0||i>=w*h||!isSelected(px,py)||d[p]!==target[0]||d[p+1]!==target[1]||d[p+2]!==target[2]||d[p+3]!==target[3])continue;d.set(replacement,p);if(px)stack.push(i-1);if(px<w-1)stack.push(i+1);if(py)stack.push(i-w);if(py<h-1)stack.push(i+w)}ctx.putImageData(im,0,0)}
  function smartFill(x,y){if(!isSelected(x,y))return;const im=ctx.getImageData(0,0,canvas.width,canvas.height),d=im.data,p=(y*canvas.width+x)*4,target=[...d.slice(p,p+4)],replacement=strokeErase?[0,0,0,0]:hexRgb($('#primaryColor').value);if(target.every((v,i)=>v===replacement[i]))return;for(let i=0;i<d.length;i+=4){const x=(i/4)%canvas.width|0,y=(i/4/canvas.width)|0;if(isSelected(x,y)&&d[i]===target[0]&&d[i+1]===target[1]&&d[i+2]===target[2]&&d[i+3]===target[3])d.set(replacement,i)}ctx.putImageData(im,0,0)}
  function pixelPerfectPoints(){const p=strokePath.filter((v,i,a)=>i===0||v.x!==a[i-1].x||v.y!==a[i-1].y),removed=new Set();for(let i=1;i<p.length-1;i++){const a=p[i-1],b=p[i],c=p[i+1],abx=b.x-a.x,aby=b.y-a.y,bcx=c.x-b.x,bcy=c.y-b.y;if(Math.abs(abx)+Math.abs(aby)!==1||Math.abs(bcx)+Math.abs(bcy)!==1||Math.abs(c.x-a.x)!==1||Math.abs(c.y-a.y)!==1)continue;let touchesRemoved=false;for(let oy=-1;oy<=1&&!touchesRemoved;oy++)for(let ox=-1;ox<=1;ox++)if(removed.has(`${b.x+ox},${b.y+oy}`)){touchesRemoved=true;break}if(!touchesRemoved)removed.add(`${b.x},${b.y}`)}return p.filter(v=>!removed.has(`${v.x},${v.y}`))}
  function renderPixelPerfectPreview(commit=false){preview.clearRect(0,0,canvas.width,canvas.height);const color=$('#primaryColor').value,points=pixelPerfectPoints();if(commit){for(const p of points)paint(p.x,p.y,color);return}preview.fillStyle=strokeErase?'#ff5656':color;preview.globalAlpha=strokeErase?.55:1;for(const p of points)for(const [x,y] of mirroredPoints(p.x,p.y))if(isSelected(x,y))preview.fillRect(x,y,1,1);preview.globalAlpha=1}
  function selectionBounds(){if(!selection)return null;if(selection.rect)return [...selection.rect];if(!selection.points?.length)return null;let x0=canvas.width,y0=canvas.height,x1=-1,y1=-1;for(const i of selection.points){const x=i%canvas.width,y=(i/canvas.width)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}return [x0,y0,x1,y1]}
  function drawSelection(bounds=null){const box=$('#selectionOutline'),maskOutline=$('#selectionMaskOutline'),maskPath=maskOutline.firstElementChild;if(selectionMask.width!==canvas.width)selectionMask.width=canvas.width;if(selectionMask.height!==canvas.height)selectionMask.height=canvas.height;selectionMaskCtx.clearRect(0,0,canvas.width,canvas.height);selectionMask.hidden=true;maskPath.setAttribute('d','');maskOutline.setAttribute('viewBox',`0 0 ${canvas.width} ${canvas.height}`);if(!selection){box.hidden=true;maskOutline.hidden=true;return}let pointsSet=selection.mask;if(!pointsSet&&selection.points?.length)pointsSet=new Set(selection.points);if(!pointsSet&&selection.rect){const [rx0,ry0,rx1,ry1]=selection.rect,w=canvas.width,h=canvas.height;const x0=Math.max(0,Math.min(w-1,rx0)),y0=Math.max(0,Math.min(h-1,ry0));const x1=Math.max(0,Math.min(w-1,rx1)),y1=Math.max(0,Math.min(h-1,ry1));if(x1>=x0&&y1>=y0){pointsSet=new Set();for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)pointsSet.add(y*w+x);}}
    if(!bounds&&pointsSet?.size){const w=canvas.width,h=canvas.height,path=[];selectionMask.hidden=false;selectionMaskCtx.fillStyle='rgba(0,0,0,.48)';selectionMaskCtx.fillRect(0,0,w,h);selectionMaskCtx.globalCompositeOperation='destination-out';for(const index of pointsSet){const x=index%w,y=(index/w)|0;selectionMaskCtx.clearRect(x,y,1,1);if(y===0||!pointsSet.has(index-w))path.push(`M${x} ${y}h1`);if(x===w-1||!pointsSet.has(index+1))path.push(`M${x+1} ${y}v1`);if(y===h-1||!pointsSet.has(index+w))path.push(`M${x+1} ${y+1}h-1`);if(x===0||!pointsSet.has(index-1))path.push(`M${x} ${y+1}v-1`);}selectionMaskCtx.globalCompositeOperation='source-over';maskPath.setAttribute('d',path.join(''));maskOutline.hidden=false;box.hidden=true;return;}
    maskOutline.hidden=true;bounds=bounds||selectionBounds();if(!bounds){box.hidden=true;return}const [x0,y0,x1,y1]=bounds;if(x1<x0||y1<y0){box.hidden=true;return}box.hidden=false;box.style.left=`${x0/canvas.width*100}%`;box.style.top=`${y0/canvas.height*100}%`;box.style.width=`${(x1-x0+1)/canvas.width*100}%`;box.style.height=`${(y1-y0+1)/canvas.height*100}%`;}
  function buildMoveGhost(){const ghost=document.createElement('canvas');ghost.width=canvas.width;ghost.height=canvas.height;const g=ghost.getContext('2d');if(selection?.points?.length){const source=ctx.getImageData(0,0,canvas.width,canvas.height),image=new ImageData(canvas.width,canvas.height);for(const i of selection.points){const p=i*4;image.data.set(source.data.subarray(p,p+4),p)}g.putImageData(image,0,0);moveGhostBounds=selectionBounds()}else{const image=ctx.getImageData(0,0,canvas.width,canvas.height);g.putImageData(image,0,0);let x0=canvas.width,y0=canvas.height,x1=-1,y1=-1;for(let i=3;i<image.data.length;i+=4)if(image.data[i]){const pixel=(i-3)/4,x=pixel%canvas.width,y=(pixel/canvas.width)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}moveGhostBounds=x1>=x0&&y1>=y0?[x0,y0,x1,y1]:null}return ghost}
  function renderMovePreview(p){if(!moveGhost)return;const dx=p.x-moveOrigin.x,dy=p.y-moveOrigin.y;preview.clearRect(0,0,canvas.width,canvas.height);preview.globalAlpha=.68;preview.drawImage(moveGhost,dx,dy);preview.globalAlpha=1;let bounds=moveGhostBounds;if(bounds){bounds=[Math.max(0,bounds[0]+dx),Math.max(0,bounds[1]+dy),Math.min(canvas.width-1,bounds[2]+dx),Math.min(canvas.height-1,bounds[3]+dy)];drawSelection(bounds)}else drawSelection()}
  function updateColorSwatches(){[['primaryColor','.color-main'],['secondaryColor','.color-secondary']].forEach(([id,selector])=>document.querySelector(selector).style.setProperty('--swatch-color',$('#'+id).value))}
  function setPrimaryColor(color){$('#primaryColor').value=color;updateColorSwatches()}
  function adjustColorBrightness(inputId,amount){const input=$('#'+inputId),hex=input.value.slice(1),r=parseInt(hex.slice(0,2),16)/255,g=parseInt(hex.slice(2,4),16)/255,b=parseInt(hex.slice(4,6),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;let h=0;if(delta){if(max===r)h=60*(((g-b)/delta)%6);else if(max===g)h=60*((b-r)/delta+2);else h=60*((r-g)/delta+4)}if(h<0)h+=360;const s=max===0?0:delta/max,v=Math.max(0,Math.min(1,max+amount)),c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;let rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];input.value='#'+rgb.map(channel=>Math.round((channel+m)*255).toString(16).padStart(2,'0')).join('');updateColorSwatches()}
    $$('[data-color-adjust]').forEach(button=>button.addEventListener('click',()=>adjustColorBrightness(button.dataset.colorAdjust,+button.dataset.brightness)));
  function constrainShapeEnd(to,shift){if(!shift||!['line','rectangle','circle'].includes(tool))return to;const dx=to.x-start.x,dy=to.y-start.y;if(tool==='line'){const distance=Math.round(Math.hypot(dx,dy));if(!distance)return to;const angle=Math.atan2(dy,dx),snapped=Math.round(angle/(Math.PI/4))*(Math.PI/4);return {x:start.x+Math.round(Math.cos(snapped)*distance),y:start.y+Math.round(Math.sin(snapped)*distance)}}const size=Math.max(Math.abs(dx),Math.abs(dy));return {x:start.x+(dx<0?-size:size),y:start.y+(dy<0?-size:size)}}
  function shapePixels(to){const x0=Math.min(start.x,to.x),x1=Math.max(start.x,to.x),y0=Math.min(start.y,to.y),y1=Math.max(start.y,to.y),points=[];if(tool==='line'){let x=start.x,y=start.y,dx=Math.abs(to.x-x),sx=x<to.x?1:-1,dy=-Math.abs(to.y-y),sy=y<to.y?1:-1,err=dx+dy;while(true){points.push([x,y]);if(x===to.x&&y===to.y)break;const e=2*err;if(e>=dy){err+=dy;x+=sx}if(e<=dx){err+=dx;y+=sy}}return points}if(tool==='rectangle'){for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(fillShapes||x===x0||x===x1||y===y0||y===y1)points.push([x,y]);return points}if(tool==='circle'){const rx=(x1-x0)/2,ry=(y1-y0)/2,cx=(x0+x1)/2,cy=(y0+y1)/2,inside=(x,y)=>((x-cx)/(rx||.5))**2+((y-cy)/(ry||.5))**2<=1.15;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(inside(x,y)&&(fillShapes||!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1)))points.push([x,y])}return points}
  function shape(to){for(const [x,y] of shapePixels(to))paint(x,y)}
  function renderShapePreview(to){shapePreview.width=canvas.width;shapePreview.height=canvas.height;preview.clearRect(0,0,canvas.width,canvas.height);preview.fillStyle=strokeErase?'#ff5656':$('#primaryColor').value;preview.globalAlpha=.62;for(const [x,y] of shapePixels(to))for(const [mx,my] of mirroredPoints(x,y))preview.fillRect(mx,my,1,1);preview.globalAlpha=1}
  function floodSelect(x,y){const d=ctx.getImageData(0,0,canvas.width,canvas.height).data,w=canvas.width,h=canvas.height,idx=(y*w+x)*4,target=[...d.slice(idx,idx+4)],seen=new Uint8Array(w*h),stack=[x+y*w],points=[];while(stack.length){const i=stack.pop();if(i<0||i>=w*h||seen[i])continue;const p=i*4;if(d[p]!==target[0]||d[p+1]!==target[1]||d[p+2]!==target[2]||d[p+3]!==target[3])continue;seen[i]=1;points.push(i);const px=i%w,py=(i/w)|0;if(px)stack.push(i-1);if(px<w-1)stack.push(i+1);if(py)stack.push(i-w);if(py<h-1)stack.push(i+w)}return points}
  function copySelection(){if(!selection)return;const image=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=[];selection.points.forEach(i=>{const p=i*4;pixels.push([i%canvas.width,(i/canvas.width)|0,...image.data.slice(p,p+4)])});return pixels}
  function moveSelection(dx,dy){if(!selection)return;const pixels=copySelection();pushUndo();const im=ctx.getImageData(0,0,canvas.width,canvas.height);selection.points.forEach(i=>im.data.fill(0,i*4,i*4+4));ctx.putImageData(im,0,0);pixels.forEach(([x,y,r,g,b,a])=>{const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<canvas.width&&ny<canvas.height)ctx.putImageData(new ImageData(new Uint8ClampedArray([r,g,b,a]),1,1),nx,ny)});selection=null;storeActive();renderComposite();renderFrames()}
  function copyToClipboard(){if(!selection)return false;const bounds=selectionBounds();if(!bounds)return false;const [x0,y0,x1,y1]=bounds,w=x1-x0+1,h=y1-y0+1,source=ctx.getImageData(0,0,canvas.width,canvas.height),image=new ImageData(w,h),mask=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(isSelected(x,y)){const from=(y*canvas.width+x)*4,to=((y-y0)*w+(x-x0))*4;image.data.set(source.data.subarray(from,from+4),to);mask.push((y-y0)*w+(x-x0))}selectionClipboard={width:w,height:h,image,mask};return true}
  function cutSelection(){if(layers[activeLayer].locked||!copyToClipboard())return;pushUndo();const image=ctx.getImageData(0,0,canvas.width,canvas.height);for(const i of selection.points)image.data.fill(0,i*4,i*4+4);ctx.putImageData(image,0,0);storeActive();renderComposite();renderFrames()}
  function pasteSelection(){if(layers[activeLayer].locked||!selectionClipboard)return;const anchor=selectionBounds(),w=selectionClipboard.width,h=selectionClipboard.height,x=anchor?anchor[0]:Math.floor((canvas.width-w)/2),y=anchor?anchor[1]:Math.floor((canvas.height-h)/2);pushUndo();const temp=document.createElement('canvas');temp.width=w;temp.height=h;const t=temp.getContext('2d');t.putImageData(selectionClipboard.image,0,0);ctx.drawImage(temp,x,y);const points=[];for(const i of selectionClipboard.mask){const px=i%w+x,py=(i/w|0)+y;if(px>=0&&py>=0&&px<canvas.width&&py<canvas.height)points.push(py*canvas.width+px)}selection={points,mask:new Set(points)};storeActive();renderComposite();renderFrames();drawSelection();setTool('move')}

  canvas.addEventListener('pointerdown',e=>{e.preventDefault();activeCanvasPointerId=e.pointerId;canvas.setPointerCapture(e.pointerId);if(e.button===1||(e.button===0&&spaceDown)){panning=true;panPoint={x:e.clientX,y:e.clientY};stage.classList.add('panning');return}const p=point(e);clearCursorPreview();start=p;last=p;shapeEnd=p;drawing=true;if(tool==='picker'){const d=ctx.getImageData(p.x,p.y,1,1).data;setPrimaryColor('#'+[...d].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join(''));drawing=false;return}if(layers[activeLayer].locked&&!['magic','picker'].includes(tool)){drawing=false;return}if (tool === 'fill' || tool === 'smartFill') {pushUndo();tool === 'fill' ? fill(p.x, p.y) : smartFill(p.x, p.y);storeActive();renderComposite();renderFrames();scheduleAutoPaletteSync();drawing = false;return;}if(tool==='magic'){const points=floodSelect(p.x,p.y);if(e.shiftKey&&selection?.points){selection.points=[...new Set([...selection.points,...points])];selection.mask=new Set(selection.points)}else selection={points,mask:new Set(points)};drawSelection();drawing=false;return}if(tool==='select'){selection={rect:[p.x,p.y,p.x,p.y],points:[]};drawSelection();return}if(tool==='move'){drawing=false;moveOrigin=p;moveBaseImage=ctx.getImageData(0,0,canvas.width,canvas.height);moveGhost=buildMoveGhost();moveStarted=false;return}pushUndo();pixelPerfectStroke=tool==='pencil'&&$('#pixelPerfect').checked&&+$('#brushSize').value===1;strokePath=tool==='pencil'?[p]:[];if(tool==='pencil'){if(pixelPerfectStroke)renderPixelPerfectPreview();else paint(p.x,p.y)}if(tool==='eraser')erase(p.x,p.y)});
  canvas.addEventListener('pointermove',e=>{if(panning){panX+=e.clientX-panPoint.x;panY+=e.clientY-panPoint.y;panPoint={x:e.clientX,y:e.clientY};wrap.style.transform=`translate(${panX}px,${panY}px)`;return}const p=point(e);$('#coords').textContent=`x: ${p.x}   y: ${p.y}`;if(!drawing&&tool!=='move')drawCursorPreview(p);if(tool==='move'&&moveOrigin){if(p.x!==moveOrigin.x||p.y!==moveOrigin.y){if(!moveStarted){if(selection?.points?.length){const cleared=ctx.getImageData(0,0,canvas.width,canvas.height);for(const i of selection.points)cleared.data.fill(0,i*4,i*4+4);ctx.putImageData(cleared,0,0)}else ctx.clearRect(0,0,canvas.width,canvas.height);moveStarted=true}renderMovePreview(p)}return}if(tool==='select'&&drawing){const x0=Math.min(start.x,p.x),y0=Math.min(start.y,p.y),x1=Math.max(start.x,p.x),y1=Math.max(start.y,p.y);selection.rect=[x0,y0,x1,y1];drawSelection();return}if(!drawing)return;if(['line','rectangle','circle'].includes(tool)){shapeEnd=constrainShapeEnd(p,e.shiftKey);renderShapePreview(shapeEnd);return}if(tool==='pencil'){drawLine(last.x,last.y,p.x,p.y,$('#primaryColor').value,true,pixelPerfectStroke);last=p;if(pixelPerfectStroke)renderPixelPerfectPreview()}else if(tool==='eraser'){eraseLine(last.x,last.y,p.x,p.y);last=p}});
  canvas.addEventListener('pointerup',e=>{activeCanvasPointerId=null;if(tool!=='move'&&!panning&&!['picker','magic','select'].includes(tool))drawCursorPreview(point(e))});
  canvas.addEventListener('pointerleave',clearCursorPreview);
  canvas.addEventListener('pointerup',e=>{if(panning){panning=false;panPoint=null;drawing=false;stage.classList.remove('panning');return}const p=point(e);if(tool==='move'&&moveOrigin){if(!moveStarted){moveGhost=null;moveGhostBounds=null;moveBaseImage=null;moveOrigin=null;drawing=false;return}const dx=p.x-moveOrigin.x,dy=p.y-moveOrigin.y;undo.push({kind:'image',frameIndex:activeFrame,layerIndex:activeLayer,image:moveBaseImage});if(undo.length>50)undo.shift();redo=[];ctx.drawImage(moveGhost,dx,dy);preview.clearRect(0,0,canvas.width,canvas.height);moveGhost=null;moveGhostBounds=null;moveBaseImage=null;moveOrigin=null;moveStarted=false;selection=null;drawing=false;pixelPerfectStroke=false;storeActive();renderComposite();renderFrames();drawSelection();return}if(tool==='select'&&selection){const x0=Math.min(start.x,p.x),y0=Math.min(start.y,p.y),x1=Math.max(start.x,p.x),y1=Math.max(start.y,p.y);selection={rect:[x0,y0,x1,y1],points:Array.from({length:(x1-x0+1)*(y1-y0+1)},(_,i)=>(y0+Math.floor(i/(x1-x0+1)))*canvas.width+x0+i%(x1-x0+1))};drawing=false;drawSelection();return}if(drawing&&['line','rectangle','circle'].includes(tool)){shape(constrainShapeEnd(p,e.shiftKey));preview.clearRect(0,0,canvas.width,canvas.height)}if (drawing) {if (pixelPerfectStroke) renderPixelPerfectPreview(true);drawing = false;pixelPerfectStroke = false;preview.clearRect(0, 0, canvas.width, canvas.height);storeActive();renderComposite();renderFrames();scheduleAutoPaletteSync();}});
  canvas.addEventListener('pointercancel',cancelPointerGesture);
  canvas.addEventListener('lostpointercapture',cancelPointerGesture);
  $('#tools').onclick=e=>{const b=e.target.closest('[data-tool]');if(b)setTool(b.dataset.tool)};
  $('#brushSize').oninput=e=>$('#brushOut').textContent=`${e.target.value} px`;
  $('#primaryColor').addEventListener('input',updateColorSwatches);$('#secondaryColor').addEventListener('input',updateColorSwatches);
  const colorHexEditor=$('#colorHexEditor'),colorHexValue=$('#colorHexValue'),colorPickerSv=$('#colorPickerSv'),colorPickerHue=$('#colorPickerHue');let editingColorId=null,originalEditingColor=null,pickerH=0,pickerS=0,pickerV=0;
  function normalizeHex(value){let hex=value.trim().replace(/^#/,'');if(/^[\da-f]{3}$/i.test(hex))hex=[...hex].map(c=>c+c).join('');return /^[\da-f]{6}$/i.test(hex)?`#${hex.toLowerCase()}`:null}
  function hexToHsv(hex){const n=normalizeHex(hex).slice(1),r=parseInt(n.slice(0,2),16)/255,g=parseInt(n.slice(2,4),16)/255,b=parseInt(n.slice(4,6),16)/255,max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let h=0;if(d){if(max===r)h=60*(((g-b)/d)%6);else if(max===g)h=60*((b-r)/d+2);else h=60*((r-g)/d+4)}if(h<0)h+=360;return {h,s:max===0?0:d/max,v:max}}
  function hsvToHex(h,s,v){const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;let rgb=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return '#'+rgb.map(n=>Math.round((n+m)*255).toString(16).padStart(2,'0')).join('')}
  function renderColorPicker(){colorPickerSv.style.setProperty('--picker-hue',pickerH);colorPickerSv.querySelector('span').style.left=`${pickerS*100}%`;colorPickerSv.querySelector('span').style.top=`${(1-pickerV)*100}%`;colorPickerHue.querySelector('span').style.top=`${pickerH/359*100}%`;colorPickerHue.setAttribute('aria-valuenow',String(Math.round(pickerH)));$('#colorPickerPrevious').style.background=originalEditingColor||'#000';$('#colorPickerCurrent').style.background=$('#'+editingColorId).value}
  function setEditingColor(value,updateHsv=true){const input=$('#'+editingColorId);input.value=value;colorHexValue.value=value.toUpperCase();colorHexValue.removeAttribute('aria-invalid');updateColorSwatches();if(updateHsv)({h:pickerH,s:pickerS,v:pickerV}=hexToHsv(value));renderColorPicker()}
  function closeColorHexEditor(cancel=false){if(cancel&&editingColorId&&originalEditingColor)setEditingColor(originalEditingColor);colorHexEditor.hidden=true;editingColorId=null;originalEditingColor=null}
  function openColorHexEditor(id){editingColorId=id;const input=$('#'+id),anchor=input.closest('label'),rect=anchor.getBoundingClientRect();originalEditingColor=input.value;$('#colorHexTitle').textContent=id==='primaryColor'?'Cor principal':'Cor secundária';({h:pickerH,s:pickerS,v:pickerV}=hexToHsv(input.value));colorHexValue.value=input.value.toUpperCase();colorHexEditor.hidden=false;colorHexEditor.style.left=`${Math.max(8,Math.min(rect.left,innerWidth-252))}px`;renderColorPicker();colorHexEditor.style.top=`${Math.max(8,Math.min(rect.bottom+8,innerHeight-colorHexEditor.offsetHeight-8))}px`;colorHexValue.focus();colorHexValue.select()}
  function updatePickerFromPosition(e){const rect=colorPickerSv.getBoundingClientRect();pickerS=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));pickerV=1-Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));setEditingColor(hsvToHex(pickerH,pickerS,pickerV),false)}
  colorPickerSv.addEventListener('pointerdown',e=>{e.preventDefault();colorPickerSv.setPointerCapture(e.pointerId);updatePickerFromPosition(e)});colorPickerSv.addEventListener('pointermove',e=>{if(e.buttons)updatePickerFromPosition(e)});
  function updateHueFromPosition(e){const rect=colorPickerHue.getBoundingClientRect();pickerH=Math.max(0,Math.min(359,Math.round((e.clientY-rect.top)/rect.height*359)));setEditingColor(hsvToHex(pickerH,pickerS,pickerV),false)}
  colorPickerHue.addEventListener('pointerdown',e=>{e.preventDefault();colorPickerHue.setPointerCapture(e.pointerId);updateHueFromPosition(e)});colorPickerHue.addEventListener('pointermove',e=>{if(e.buttons)updateHueFromPosition(e)});colorPickerHue.addEventListener('keydown',e=>{const step=e.shiftKey?10:1;if(e.key==='ArrowUp'||e.key==='ArrowRight'){e.preventDefault();pickerH=(pickerH+step)%360;setEditingColor(hsvToHex(pickerH,pickerS,pickerV),false)}else if(e.key==='ArrowDown'||e.key==='ArrowLeft'){e.preventDefault();pickerH=(pickerH-step+360)%360;setEditingColor(hsvToHex(pickerH,pickerS,pickerV),false)}});
  ['primaryColor','secondaryColor'].forEach(id=>$('#'+id).addEventListener('click',e=>{e.preventDefault();openColorHexEditor(id)}));
  colorHexValue.addEventListener('input',()=>{const color=colorHexValue.value.trim().replace(/^#/,'').length===6&&normalizeHex(colorHexValue.value);if(color)setEditingColor(color);else colorHexValue.setAttribute('aria-invalid','true')});
  $('#colorPickerPrevious').onclick=()=>{if(originalEditingColor)setEditingColor(originalEditingColor)};
  $('#colorHexApply').onclick=()=>{const color=normalizeHex(colorHexValue.value);if(!color){colorHexValue.setAttribute('aria-invalid','true');colorHexValue.focus();return}setEditingColor(color);closeColorHexEditor()};
  $('#colorHexCancel').onclick=$('#colorHexClose').onclick=()=>closeColorHexEditor(true);
  colorHexValue.addEventListener('keydown',e=>{if(e.key==='Enter')$('#colorHexApply').click();if(e.key==='Escape')closeColorHexEditor(true)});
  document.addEventListener('pointerdown',e=>{if(!colorHexEditor.hidden&&!colorHexEditor.contains(e.target)&&!e.target.closest('.color-main,.color-secondary'))closeColorHexEditor()});
  $('#swapColors').onclick=()=>{const a=$('#primaryColor').value,b=$('#secondaryColor').value;$('#primaryColor').value=b;$('#secondaryColor').value=a;updateColorSwatches()};
  $('#addPaletteColor').onclick=()=>{const color=$('#primaryColor').value.toLowerCase();if(paletteValues.includes(color)||paletteValues.length>=64)return;paletteValues.push(color);renderPalette()};
  $('#clearPaletteBtn').onclick = () => { if (!paletteValues.length) return; if (!confirm('Limpar todas as cores da paleta?')) return; paletteValues = []; renderPalette();};
  $('#importPaletteBtn').onclick=()=>$('#paletteInput').click();$('#paletteInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const lines=(await file.text()).split(/\r?\n/),jasc=lines.some(l=>l.trim().toUpperCase()==='JASC-PAL'),ext=file.name.toLowerCase().split('.').pop(),start=jasc?lines.findIndex(l=>l.trim().toUpperCase()==='JASC-PAL')+3:0,found=[];for(const raw of lines.slice(start)){const line=raw.trim();if(!line||line.startsWith(';')||line.startsWith('# ')||/^(GIMP Palette|Name:|Columns:|\s*#)$/i.test(line))continue;const nums=line.split(/\s+/);if((jasc||ext==='gpl')&&nums.length>=3&&nums.slice(0,3).every(v=>/^\d+$/.test(v))){const rgb=nums.slice(0,3).map(Number);if(rgb.every(v=>v>=0&&v<=255))found.push('#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join(''));continue}let hex=line.replace(/^#/,'');if(hex.length===3&&/^[\da-f]{3}$/i.test(hex))hex=[...hex].map(c=>c+c).join('');if(/^[\da-f]{6}$/i.test(hex))found.push('#'+hex.toLowerCase())}if(!found.length)throw new Error('Não encontrei cores no arquivo.');if(confirm(`Encontrei ${found.length} cores. OK substitui a paleta; Cancelar acrescenta as cores.`))paletteValues=[];for(const color of found)if(!paletteValues.includes(color)&&paletteValues.length<64)paletteValues.push(color);renderPalette()}catch(err){alert(`Não foi possível importar a paleta: ${err.message}`)}finally{e.target.value=''}};
  $('#exportPaletteBtn').onclick=()=>{if(!paletteValues.length){alert('A paleta está vazia.');return}const rows=['GIMP Palette','Name: Mirkon Pixl','#',...paletteValues.map(color=>{const rgb=color.slice(1).match(/../g).map(v=>parseInt(v,16));return `${String(rgb[0]).padStart(3)} ${String(rgb[1]).padStart(3)} ${String(rgb[2]).padStart(3)} ${color.toUpperCase()}`})];downloadBlob(new Blob([rows.join('\n')],{type:'text/plain'}),'mirkon-palette.gpl')};
  $('#zoomIn').onclick=()=>setZoom(zoom+1);$('#zoomOut').onclick=()=>setZoom(zoom-1);stage.addEventListener('wheel',e=>{e.preventDefault();setZoomAt(zoom+(e.deltaY<0?1:-1),e.clientX,e.clientY)},{passive:false});$('#resetView').onclick=()=>{panX=panY=0;wrap.style.transform='';setZoom(8)};$('#alignCenterBtn').onclick=e=>alignImageToCenter(e.shiftKey?'allFrames':(e.ctrlKey||e.metaKey)?'allLayers':'active');
  $('#gridBtn').onclick=e=>{gridOn=!gridOn;e.currentTarget.classList.toggle('grid-on',gridOn);$('#settingsGridToggle').checked=gridOn;drawGrid()};
  $('#settingsGridToggle').onchange=e=>{gridOn=e.target.checked;$('#gridBtn').classList.toggle('grid-on',gridOn);drawGrid()};
  const settingsPanel=$('#settingsPanel'),settingsBtn=$('#settingsBtn'),settingsControl=$('.settings-control');function closeSettings(){settingsPanel.hidden=true;settingsBtn.setAttribute('aria-expanded','false')}settingsBtn.onclick=()=>{settingsPanel.hidden=!settingsPanel.hidden;settingsBtn.setAttribute('aria-expanded',String(!settingsPanel.hidden))};$('#settingsClose').onclick=closeSettings;document.addEventListener('pointerdown',e=>{if(!settingsPanel.hidden&&!settingsControl.contains(e.target))closeSettings()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!settingsPanel.hidden)closeSettings()});$$('[data-settings-tab]').forEach(tab=>tab.onclick=()=>{const page=tab.dataset.settingsTab;$$('[data-settings-tab]').forEach(b=>{b.classList.toggle('active',b===tab);b.setAttribute('aria-selected',String(b===tab))});$('#settingsGridPage').hidden=page!=='grid';$('#settingsTilePage').hidden=page!=='tile';$('#settingsLayerPage').hidden=page!=='layers'});
  $('#tileModeToggle').onchange=e=>{tileMode=e.target.checked;drawTileModePreview()};$('#tileMaskOpacity').oninput=e=>{tileMaskOpacity=+e.target.value;$('#tileMaskValue').textContent=tileMaskOpacity.toFixed(2);drawTileModePreview()};
  $$('.grid-presets button').forEach(b=>b.onclick=()=>{const [w,h]=b.dataset.gridSize.split(',').map(Number);$('#gridWidth').value=w;$('#gridHeight').value=h;drawGrid()});
  $('#gridWidth').addEventListener('input',drawGrid);$('#gridHeight').addEventListener('input',drawGrid);$('#gridColor').addEventListener('input',drawGrid);
  function setMirror(mode){mirrorMode=mode;[['mirrorH','h'],['mirrorV','v'],['mirrorD','both']].forEach(([id,m])=>$('#'+id).classList.toggle('mirror-active',mirrorMode===m));$('#mirrorOff').classList.toggle('mirror-active',mirrorMode==='none');drawGrid();if(pixelPerfectStroke)renderPixelPerfectPreview();if(drawing&&['line','rectangle','circle'].includes(tool))renderShapePreview(shapeEnd||start)}
  $('#mirrorH').onclick=()=>setMirror('h');$('#mirrorV').onclick=()=>setMirror('v');$('#mirrorD').onclick=()=>setMirror('both');$('#mirrorOff').onclick=()=>setMirror('none');
  $('#addFrame').onclick=()=>{pushStructureUndo();const frame={meta:layers.map(l=>({...l})),layers:layers.map(()=>newLayerImage())};frames.splice(activeFrame+1,0,frame);selectFrame(activeFrame+1)};
  $('#duplicateFrame').onclick=()=>{pushStructureUndo();const source=frames[activeFrame],copy={meta:source.meta.map(l=>({...l})),layers:source.layers.map(im=>new ImageData(new Uint8ClampedArray(im.data),canvas.width,canvas.height)),skeleton:copyPose(source.skeleton)};frames.splice(activeFrame+1,0,copy);selectFrame(activeFrame+1)};
  $('#deleteFrame').onclick=()=>{if(frames.length<2)return;pushStructureUndo();frames.splice(activeFrame,1);activeFrame=Math.max(0,activeFrame-1);layers=frames[activeFrame].meta;activeLayer=Math.min(activeLayer,layers.length-1);ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()};
  function shiftFrame(delta){const to=activeFrame+delta;if(to<0||to>=frames.length)return;pushStructureUndo();[frames[activeFrame],frames[to]]=[frames[to],frames[activeFrame]];activeFrame=to;layers=frames[to].meta;activeLayer=Math.min(activeLayer,layers.length-1);ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()}
  $('#frameLeft').onclick=()=>shiftFrame(-1);$('#frameRight').onclick=()=>shiftFrame(1);
  function shiftLayer(delta){const to=activeLayer+delta;if(to<0||to>=layers.length)return;pushStructureUndo();[layers[activeLayer],layers[to]]=[layers[to],layers[activeLayer]];[frames[activeFrame].layers[activeLayer],frames[activeFrame].layers[to]]=[frames[activeFrame].layers[to],frames[activeFrame].layers[activeLayer]];activeLayer=to;ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()}
  $('#mergeLayerDown').onclick = () => {
  if (activeLayer >= layers.length - 1) return; // já está na camada mais baixa
  const topLayer = layers[activeLayer];
  const bottomLayer = layers[activeLayer + 1];
  if (topLayer?.locked || bottomLayer?.locked) return;

  pushStructureUndo();

  const frameImages = frames[activeFrame].layers;
  const topImg = frameImages[activeLayer];
  const bottomImg = frameImages[activeLayer + 1];

  const outCanvas = document.createElement('canvas');
  outCanvas.width = canvas.width;
  outCanvas.height = canvas.height;
  const octx = outCanvas.getContext('2d');

  const drawLayerData = (imageData, opacity) => {
    const temp = document.createElement('canvas');
    temp.width = canvas.width;
    temp.height = canvas.height;
    temp.getContext('2d').putImageData(imageData, 0, 0);
    octx.globalAlpha = Math.max(0, Math.min(1, opacity ?? 1));
    octx.drawImage(temp, 0, 0);
  };

  // A opacidade reduzida das layers inativas é apenas visual; a mesclagem usa ambas a 100%.
  drawLayerData(bottomImg, 1);
  drawLayerData(topImg, 1);
  octx.globalAlpha = 1;

  frameImages[activeLayer + 1] = octx.getImageData(0, 0, canvas.width, canvas.height);
  frameImages.splice(activeLayer, 1);
  layers.splice(activeLayer, 1);
  applyActiveLayerOpacity();

  ctx.putImageData(activeImage(), 0, 0);
  renderLayers();
  renderComposite();
  renderFrames();
  };
  $('#layerUp').onclick=()=>shiftLayer(-1);$('#layerDown').onclick=()=>shiftLayer(1);
  $('#toggleOtherLayers').onclick = () => {const others = layers.filter((_, i) => i !== activeLayer);const show = !others.some(l => l.visible); // all hidden? then show
  others.forEach(l => l.visible = show);renderLayers();renderComposite();renderFrames();};
  function applyActiveLayerOpacity() {layers.forEach((layer, index) => {layer.opacity = index === activeLayer ? 1 : inactiveLayerOpacity;});}
  function syncInactiveOpacityUi() {const pct = Math.round(inactiveLayerOpacity * 100);$('#opacity').value = pct;$('#opacityOut').textContent = pct + '%';}
  $('#addLayer').onclick=()=>{pushStructureUndo();layers.unshift({name:`Camada ${layers.length+1}`,visible:true,opacity:1,locked:false});frames[activeFrame].layers.unshift(newLayerImage());activeLayer=0;applyActiveLayerOpacity();ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()};
  $('#duplicateLayer').onclick=()=>{pushStructureUndo();const source=frames[activeFrame].layers[activeLayer],meta={...layers[activeLayer],name:`${layers[activeLayer].name} cópia`,locked:false};layers.splice(activeLayer+1,0,meta);frames[activeFrame].layers.splice(activeLayer+1,0,new ImageData(new Uint8ClampedArray(source.data),canvas.width,canvas.height));activeLayer++;applyActiveLayerOpacity();ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()};
  $('#cloneLayerToFrames').onclick=()=>{if(frames.length<2)return;pushStructureUndo();const sourceMeta={...frames[activeFrame].meta[activeLayer],locked:false},sourcePixels=new Uint8ClampedArray(frames[activeFrame].layers[activeLayer].data);frames.forEach((frame,frameIndex)=>{if(frameIndex===activeFrame)return;const insertAt=Math.min(activeLayer,frame.layers.length);frame.layers.splice(insertAt,0,new ImageData(new Uint8ClampedArray(sourcePixels),canvas.width,canvas.height));frame.meta.splice(insertAt,0,{...sourceMeta})});layers=frames[activeFrame].meta;ctx.putImageData(activeImage(),0,0);renderLayers();renderComposite();renderFrames()};
  $('#opacity').oninput = e => {const pct = Math.max(0, Math.min(100, +e.target.value || 0));$('#opacityOut').textContent = pct + '%';inactiveLayerOpacity = pct / 100;applyActiveLayerOpacity();renderComposite();renderFrames();};
  $$('.anchor-option').forEach(button=>button.onclick=()=>{$$('.anchor-option').forEach(option=>{const active=option===button;option.classList.toggle('active',active);option.setAttribute('aria-pressed',String(active))})});
  $('#resizeBtn').onclick=()=>{syncResizeState();const w=Math.max(1,Math.min(512,Math.round(+$('#widthInput').value||1))),h=Math.max(1,Math.min(512,Math.round(+$('#heightInput').value||1))),oldW=canvas.width,oldH=canvas.height,anchor=$('.anchor-option.active')?.dataset.anchor||'top-left';if(w===oldW&&h===oldH)return;pushStructureUndo();$('#widthInput').value=w;$('#heightInput').value=h;storeActive();frames.forEach(f=>f.layers=f.layers.map(image=>{const src=document.createElement('canvas');src.width=oldW;src.height=oldH;src.getContext('2d').putImageData(image,0,0);const out=document.createElement('canvas');out.width=w;out.height=h;const ox=out.getContext('2d');ox.imageSmoothingEnabled=false;const dx=anchor.endsWith('left')?0:anchor.endsWith('right')?w-oldW:Math.floor((w-oldW)/2),dy=anchor.startsWith('top')?0:anchor.startsWith('bottom')?h-oldH:Math.floor((h-oldH)/2);ox.drawImage(src,dx,dy);return ox.getImageData(0,0,w,h)}));canvas.width=w;canvas.height=h;composite.width=w;composite.height=h;syncResizeState();ctx.putImageData(activeImage(),0,0);setZoom(zoom);renderComposite();renderFrames()};
  function transform(type){
    if(layers[activeLayer]?.locked)return;
    const hasSelection=!!(selection?.points?.length||selection?.rect),bounds=hasSelection?selectionBounds():[0,0,canvas.width-1,canvas.height-1];
    if(!bounds)return;
    const [x0,y0,x1,y1]=bounds,boxW=x1-x0+1,boxH=y1-y0+1,rotate=type==='rotateL'||type==='rotateR',outW=rotate?boxH:boxW,outH=rotate?boxW:boxH;
    const targetX=rotate?Math.floor(x0+boxW/2-outW/2):x0,targetY=rotate?Math.floor(y0+boxH/2-outH/2):y0;
    let sourcePoints;
    if(selection?.points?.length)sourcePoints=[...selection.points];
    else if(selection?.rect){sourcePoints=[];for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)sourcePoints.push(y*canvas.width+x)}
    else sourcePoints=Array.from({length:canvas.width*canvas.height},(_,i)=>i);
    pushUndo();const image=ctx.getImageData(0,0,canvas.width,canvas.height),transformed=new ImageData(outW,outH),nextPoints=[];
    for(const index of sourcePoints){const sx=index%canvas.width,sy=(index/canvas.width)|0;if(sx<x0||sx>x1||sy<y0||sy>y1)continue;const lx=sx-x0,ly=sy-y0;let tx,ty;if(type==='flipH'){tx=boxW-1-lx;ty=ly}else if(type==='flipV'){tx=lx;ty=boxH-1-ly}else if(type==='rotateR'){tx=boxH-1-ly;ty=lx}else{tx=ly;ty=boxW-1-lx}const dx=targetX+tx,dy=targetY+ty,p=index*4;if(dx<0||dy<0||dx>=canvas.width||dy>=canvas.height)continue;transformed.data.set(image.data.subarray(p,p+4),(ty*outW+tx)*4);image.data.fill(0,p,p+4);nextPoints.push(dy*canvas.width+dx)}
    ctx.putImageData(image,0,0);const temp=document.createElement('canvas');temp.width=outW;temp.height=outH;temp.getContext('2d').putImageData(transformed,0,0);ctx.drawImage(temp,targetX,targetY);
    if(hasSelection){selection={points:nextPoints,mask:new Set(nextPoints)};drawSelection()}storeActive();renderComposite();renderFrames()
  }
  $$('.transform-grid button').forEach(b=>b.onclick=()=>transform(b.dataset.transform));


  const colorShiftBtn = $('#colorShiftBtn'), colorShiftPanel = $('#colorShiftPanel'), shiftToleranceInput = $('#shiftTolerance');
  let toolBeforePick = null;

  function stopPicking() {
    if (!toolBeforePick) return;
    setTool(toolBeforePick);
    toolBeforePick = null;
  }
  function closeColorShiftPanel() {
    colorShiftPanel.hidden = true;
    colorShiftBtn.setAttribute('aria-expanded', 'false');
    stopPicking();
  }
  colorShiftBtn.addEventListener('click', () => {
    if (!colorShiftPanel.hidden) return closeColorShiftPanel();
    colorShiftPanel.hidden = false;
    colorShiftBtn.setAttribute('aria-expanded', 'true');
  });
  $('#colorShiftClose').addEventListener('click', closeColorShiftPanel);
  shiftToleranceInput.addEventListener('input', () => {
    $('#shiftToleranceOut').textContent = `${shiftToleranceInput.value}°`;
  });
  document.addEventListener('pointerdown', e => {
    if (!colorShiftPanel.hidden && !colorShiftPanel.contains(e.target) && !colorShiftBtn.contains(e.target)) closeColorShiftPanel();
  });
  $('#shiftPickSourceBtn').addEventListener('click', () => {
    toolBeforePick ??= tool;
    setTool('picker');
  });
  canvas.addEventListener('pointerdown', e => {
    if (!toolBeforePick || e.button !== 0 || spaceDown) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // keeps the box open
    const p = point(e), [r, g, b, a] = ctx.getImageData(p.x, p.y, 1, 1).data;
    if (!a) return; // empty pixel, try again
    $('#shiftSourceColor').value = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    window.addEventListener('pointerup', stopPicking, { once: true });
  }, true);

  function rgbToHsv(r, g, b) {return hexToHsv('#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''));}

  function shiftImageDataColor(imageData, source, target, tolerance) {const d = imageData.data;const w = imageData.width;let changed = false;for (let i = 0; i < d.length; i += 4) {const x = (i / 4) % w;const y = Math.floor(i / 4 / w);if (!d[i + 3] || !isSelected(x, y)) continue;const hsv = rgbToHsv(d[i], d[i + 1], d[i + 2]);const diff = Math.abs(hsv.h - source.h);if (hsv.s < 0.12 || Math.min(diff, 360 - diff) > tolerance) continue;const hue = (hsv.h + target.h - source.h + 360) % 360;const sat = Math.min(1, hsv.s * target.s / source.s);const rgb = hexRgb(hsvToHex(hue, sat, hsv.v));for (let c = 0; c < 3; c++) {if (d[i + c] !== rgb[c]) changed = true;d[i + c] = rgb[c];}}return changed;}

  function applyLayerColorShift() {
    const allLayers = !!$('#shiftAllLayers')?.checked;
    const source = hexToHsv($('#shiftSourceColor').value);
    const target = hexToHsv($('#shiftTargetColor').value);
    if (source.s < 0.12) return alert('Escolha uma cor de origem que não seja cinza, preto ou branco.');
    const tolerance = +shiftToleranceInput.value;
    if (!allLayers) {if (layers[activeLayer].locked) return alert('A camada está bloqueada.');const image = ctx.getImageData(0, 0, canvas.width, canvas.height);if (!shiftImageDataColor(image, source, target, tolerance)) {return alert('Nenhum pixel mudou. Tente outra cor ou mais tolerância.');}pushUndo();ctx.putImageData(image, 0, 0);storeActive();renderComposite();renderFrames();closeColorShiftPanel();return;}
    storeActive();
    const frameImages = frames[activeFrame].layers;
    const candidates = [];
    for (let idx = 0; idx < frameImages.length; idx++) {if (layers[idx]?.locked) continue;      const copy = new ImageData(new Uint8ClampedArray(frameImages[idx].data), canvas.width, canvas.height);if (shiftImageDataColor(copy, source, target, tolerance)) {candidates.push({ idx, image: copy });}}

    if (!candidates.length) {return alert('Nenhum pixel mudou nas camadas desbloqueadas. Tente outra cor ou mais tolerância.');}

    pushStructureUndo();
    for (const { idx, image } of candidates) {frameImages[idx] = image;if (idx === activeLayer) ctx.putImageData(image, 0, 0);}
    renderComposite();
    renderFrames();
    closeColorShiftPanel();
  }       
  $('#applyColorShiftBtn').addEventListener('click', applyLayerColorShift);

  $('#exportBtn').onclick=()=>{storeActive();const a=document.createElement('a');a.download='mirkon-pixl.png';a.href=scaledCanvas(frameCanvas(activeFrame),pngScale()).toDataURL('image/png');a.click()};
  const exportOptions=$('.export-options');exportOptions.addEventListener('mouseenter',()=>{exportOptions.open=true});exportOptions.addEventListener('mouseleave',()=>{if(!exportOptions.contains(document.activeElement))exportOptions.open=false});exportOptions.addEventListener('focusin',()=>{exportOptions.open=true});exportOptions.addEventListener('focusout',e=>{if(!exportOptions.matches(':hover')&&!exportOptions.contains(e.relatedTarget))exportOptions.open=false});
  function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function gifBytes(){
    const out=[],ascii=s=>{for(const c of s)out.push(c.charCodeAt(0))},u16=n=>out.push(n&255,(n>>8)&255),palette=[],rawFrames=frames.map((_,i)=>frameCanvas(i).getContext('2d').getImageData(0,0,canvas.width,canvas.height).data),colors=new Map();let exact=true;
    for(const image of rawFrames){for(let p=0;p<image.length;p+=4){if(image[p+3]<128)continue;const key=image[p]<<16|image[p+1]<<8|image[p+2];if(!colors.has(key)){if(colors.size>=255){exact=false;break}colors.set(key,colors.size+1)}}if(!exact)break}
    if(exact){palette.push(0,0,0);for(let i=1;i<256;i++)palette.push(0,0,0);for(const [key,index] of colors){const i=index*3;palette[i]=(key>>16)&255;palette[i+1]=(key>>8)&255;palette[i+2]=key&255}}
    else{for(let i=0;i<256;i++){let q=i===0?0:i===255?255:i-1,r=(q>>5)&7,g=(q>>2)&7,b=q&3;palette.push(i===0?0:Math.round(r*255/7),i===0?0:Math.round(g*255/7),i===0?0:b*85)}}
    ascii('GIF89a');u16(canvas.width);u16(canvas.height);out.push(0xf7,0,0);out.push(...palette);
    out.push(0x21,0xff,0x0b);ascii('NETSCAPE2.0');out.push(3,1,0,0,0);
    const fps=currentFps(),delay=Math.max(1,Math.round(100/fps));
    for(let fi=0;fi<frames.length;fi++){
      const image=rawFrames[fi],indices=new Uint8Array(canvas.width*canvas.height);
      for(let p=0,i=0;p<image.length;p+=4,i++){if(image[p+3]<128){indices[i]=0;continue}if(exact){indices[i]=colors.get(image[p]<<16|image[p+1]<<8|image[p+2]);continue}const q=(image[p]>>5)<<5|(image[p+1]>>5)<<2|(image[p+2]>>6);indices[i]=q===255?255:q+1}
      out.push(0x21,0xf9,4,9);u16(delay);out.push(0,0);
      out.push(0x2c);u16(0);u16(0);u16(canvas.width);u16(canvas.height);out.push(0,8);
      const encoded=gifLzw(indices);for(let i=0;i<encoded.length;i+=255){const block=encoded.subarray(i,i+255);out.push(block.length,...block)}out.push(0);
    }
    out.push(0x3b);return new Uint8Array(out);
  }
  function gifLzw(data){let width=9,next=258,dict=new Map(),bits=0,acc=0,bytes=[];const emit=code=>{acc|=code<<bits;bits+=width;while(bits>=8){bytes.push(acc&255);acc>>=8;bits-=8}};emit(256);if(!data.length){emit(257);if(bits)bytes.push(acc&255);return new Uint8Array(bytes)}let prefix=data[0];for(let i=1;i<data.length;i++){const value=data[i],key=(prefix<<8)|value;if(dict.has(key)){prefix=dict.get(key);continue}emit(prefix);if(next<4096){dict.set(key,next++);if(next===(1<<width)+1&&width<12)width++}else{emit(256);dict=new Map();next=258;width=9}prefix=value}emit(prefix);emit(257);if(bits)bytes.push(acc&255);return new Uint8Array(bytes)}
  $('#exportGifBtn').onclick=()=>{try{storeActive();downloadBlob(new Blob([gifBytes()],{type:'image/gif'}),'mirkon-animacao.gif')}catch(err){alert(`Não foi possível exportar o GIF: ${err.message}`)}finally{renderComposite()}};
  $('#exportSheetBtn').onclick=()=>{const fallback=Math.max(1,Math.ceil(Math.sqrt(frames.length))),answer=prompt(`Colunas do sprite sheet (1 a ${frames.length}):`,fallback);if(answer===null)return;const cols=Math.max(1,Math.min(frames.length,parseInt(answer,10)||fallback)),rows=Math.ceil(frames.length/cols),w=cols*canvas.width,h=rows*canvas.height;if(w>8192||h>8192){alert('O sprite sheet excede o tamanho máximo de 8192 px por lado.');return}const sheet=document.createElement('canvas');sheet.width=w;sheet.height=h;const sctx=sheet.getContext('2d');for(let i=0;i<frames.length;i++)sctx.drawImage(frameCanvas(i),(i%cols)*canvas.width,Math.floor(i/cols)*canvas.height);sheet.toBlob(blob=>{if(blob)downloadBlob(blob,'mirkon-spritesheet.png')},'image/png')};
  const LOCAL_PROJECTS_KEY='mirkonpixl.localProjects.v1';
  function readLocalProjects(){try{const value=JSON.parse(localStorage.getItem(LOCAL_PROJECTS_KEY)||'[]');return Array.isArray(value)?value.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&typeof p.payload==='string'):[]}catch{return []}}
  function writeLocalProjects(items){localStorage.setItem(LOCAL_PROJECTS_KEY,JSON.stringify(items))}
  function makeProjectData(){storeActive();return {format:'MirkonPixlWeb',version:2,width:canvas.width,height:canvas.height,frames:frames.map(f=>({meta:f.meta.map(l=>({name:l.name,visible:l.visible,opacity:l.opacity,locked:!!l.locked})),layers:f.layers.map(imageToBase64),skeleton:copyPose(f.skeleton)})),fps:+$('#fps').value,primaryColor:$('#primaryColor').value,secondaryColor:$('#secondaryColor').value}}
  function confirmUnsavedChanges(action){
    cancelPointerGesture();
    if(playback!==null){clearTimeout(playback);playback=null;playbackTick=null;setPlaybackIcon(false);ctx.putImageData(activeImage(),0,0);renderComposite();$$('.frame').forEach((frame,index)=>frame.classList.toggle('active',index===activeFrame))}
    if(lastSavedProjectSnapshot!==null){try{if(JSON.stringify(makeProjectData())===lastSavedProjectSnapshot)return true}catch{}}
    return confirm(`Há alterações não salvas. Deseja descartá-las para ${action}?`)
  }
  function markProjectSaved(project=null){try{lastSavedProjectSnapshot=JSON.stringify(project||makeProjectData())}catch{lastSavedProjectSnapshot=null}}
  function updateLocalProjectList(){const host=$('#localProjectsList'),items=readLocalProjects().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));host.innerHTML='';if(!items.length){host.innerHTML='<p class="local-projects-empty">Nenhum projeto salvo neste navegador.</p>';selectedLocalProjectId=null}else items.forEach(item=>{const button=document.createElement('button');button.type='button';button.className='local-project-item'+(item.id===selectedLocalProjectId?' selected':'');button.setAttribute('role','option');button.setAttribute('aria-selected',String(item.id===selectedLocalProjectId));const title=document.createElement('span');title.textContent=item.name;const meta=document.createElement('small');meta.textContent=`${item.width} × ${item.height} · ${item.frames} quadros`;button.append(title,meta);button.onclick=()=>{selectedLocalProjectId=item.id;$('#localProjectName').value=item.name;updateLocalProjectList()};host.append(button)});$('#openLocalProject').disabled=!selectedLocalProjectId;$('#duplicateLocalProject').disabled = !selectedLocalProjectId;$('#renameLocalProject').disabled=!selectedLocalProjectId;$('#deleteLocalProject').disabled=!selectedLocalProjectId;$('#localProjectsStatus').textContent=items.length?`${items.length} projeto${items.length===1?'':'s'} salvo${items.length===1?'':'s'} neste navegador.`:''}
  function makeDuplicateProjectName(baseName, existingItems) {const taken = new Set(existingItems.map(p => p.name.toLocaleLowerCase()));const first = `${baseName} (cópia)`;if (!taken.has(first.toLocaleLowerCase())) return first;let n = 2;while (taken.has(`${baseName} (cópia ${n})`.toLocaleLowerCase())) n++;return `${baseName} (cópia ${n})`;}
  function openLocalProjects(){const active=readLocalProjects().find(p=>p.id===currentLocalProjectId);selectedLocalProjectId=active?.id||null;$('#localProjectName').value=active?.name||($('#docName').textContent==='Sem título'?'':$('#docName').textContent.replace(/\.mirkonpixl$/i,''));updateLocalProjectList();$('#localProjectsDialog').showModal()}
  $('#localProjectsBtn').onclick=openLocalProjects;$('#localProjectsDialog form').addEventListener('submit',e=>e.preventDefault());$('#closeLocalProjects').onclick=()=>$('#localProjectsDialog').close();$('#localProjectsDialog').addEventListener('click',e=>{if(e.target===$('#localProjectsDialog'))$('#localProjectsDialog').close()});
  $('#saveLocalProject').onclick=()=>{const name=$('#localProjectName').value.trim();if(!name){$('#localProjectsStatus').textContent='Digite um nome para o projeto.';$('#localProjectName').focus();return}const items=readLocalProjects();let existing=currentLocalProjectId?items.find(p=>p.id===currentLocalProjectId):null;const duplicate=items.find(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&p.id!==existing?.id);if(existing&&!confirm(`Substituir o projeto salvo “${existing.name}” pelas alterações atuais?`))return;if(duplicate){if(!confirm(`Já existe um projeto chamado “${duplicate.name}”. Deseja substituí-lo?`))return;existing=duplicate}try{const project=makeProjectData(),record={id:existing?.id||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name,width:project.width,height:project.height,frames:project.frames.length,updatedAt:Date.now(),payload:JSON.stringify(project)};const next=items.filter(p=>p.id!==record.id);next.push(record);writeLocalProjects(next);currentLocalProjectId=record.id;selectedLocalProjectId=record.id;$('#docName').textContent=name;markProjectSaved(project);updateLocalProjectList();$('#localProjectsStatus').textContent=`“${name}” salvo neste navegador.`}catch(err){$('#localProjectsStatus').textContent='Não foi possível salvar. O armazenamento local pode estar cheio.';alert(`Falha ao salvar no navegador: ${err.name==='QuotaExceededError'?'o armazenamento local está cheio. Exclua projetos antigos ou use “Salvar projeto” para exportar um arquivo.':err.message}`)}};
  $('#openLocalProject').onclick=()=>{const record=readLocalProjects().find(p=>p.id===selectedLocalProjectId);if(!record)return;try{const p=JSON.parse(record.payload);if(p.format!=='MirkonPixlWeb'||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<1||p.height<1||p.width>512||p.height>512||!Array.isArray(p.frames)||!p.frames.length)throw new Error('Os dados salvos não formam um projeto Mirkon Pixl válido.');const fallback=p.layers||[{name:'Camada 1',visible:true,opacity:1}],nextFrames=p.frames.map(f=>{const meta=(f.meta||fallback).map(l=>({name:String(l.name||'Camada'),visible:l.visible!==false,opacity:Math.max(0,Math.min(1,Number.isFinite(Number(l.opacity))?Number(l.opacity):1)),locked:!!l.locked}));if(!Array.isArray(f.layers)||f.layers.length!==meta.length)throw new Error('A estrutura de camadas do projeto está inconsistente.');return {meta,layers:f.layers.map(b64=>base64ToImage(b64,p.width,p.height)),skeleton:copyPose(f.skeleton)}});if(!confirmUnsavedChanges('abrir outro projeto'))return;storeActive();frames=nextFrames;activeFrame=activeLayer=0;layers=frames[0].meta;canvas.width=composite.width=p.width;canvas.height=composite.height=p.height;ctx.putImageData(activeImage(),0,0);$('#widthInput').value=p.width;$('#heightInput').value=p.height;$('#fps').value=p.fps||8;$('#primaryColor').value=p.primaryColor||'#a7f36b';$('#secondaryColor').value=p.secondaryColor||'#17191d';$('#docName').textContent=record.name;undo=[];redo=[];selection=null;drawSelection();setZoom(Math.min(12,Math.max(2,Math.floor(480/Math.max(p.width,p.height)))));renderLayers();renderComposite();renderFrames();currentLocalProjectId=record.id;markProjectSaved();$('#localProjectsDialog').close()}catch(err){alert(`Não foi possível abrir o projeto salvo: ${err.message}`)}};
  $('#duplicateLocalProject').onclick = () => {const record = readLocalProjects().find(p => p.id === selectedLocalProjectId);if (!record) return;const items = readLocalProjects();const typedName = $('#localProjectName').value.trim();const baseName = typedName && typedName.toLocaleLowerCase() !== record.name.toLocaleLowerCase()? typedName: record.name;const copyName = makeDuplicateProjectName(baseName, items);const copyRecord = {id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),name: copyName,width: record.width,height: record.height,frames: record.frames,updatedAt: Date.now(),payload: record.payload,};try {writeLocalProjects([...items, copyRecord]);selectedLocalProjectId = copyRecord.id;$('#localProjectName').value = copyName;updateLocalProjectList();$('#localProjectsStatus').textContent = `Cópia criada como “${copyName}”.`;} catch (err) {$('#localProjectsStatus').textContent = 'Não foi possível duplicar. O armazenamento local pode estar cheio.';alert(`Falha ao duplicar no navegador: ${err.name === 'QuotaExceededError' ? 'o armazenamento local está cheio. Exclua projetos antigos ou use “Salvar projeto” para exportar um arquivo.' : err.message}`);}};
  $('#renameLocalProject').onclick=()=>{const record=readLocalProjects().find(p=>p.id===selectedLocalProjectId),name=$('#localProjectName').value.trim();if(!record)return;if(!name){$('#localProjectsStatus').textContent='Digite um nome para o projeto.';return}if(readLocalProjects().some(p=>p.id!==record.id&&p.name.toLocaleLowerCase()===name.toLocaleLowerCase())){$('#localProjectsStatus').textContent='Já existe um projeto com esse nome.';return}const items=readLocalProjects(),target=items.find(p=>p.id===record.id);target.name=name;target.updatedAt=Date.now();writeLocalProjects(items);if(currentLocalProjectId===record.id)$('#docName').textContent=name;updateLocalProjectList();$('#localProjectName').value=name;$('#localProjectsStatus').textContent='Projeto renomeado.'};
  $('#deleteLocalProject').onclick=()=>{const record=readLocalProjects().find(p=>p.id===selectedLocalProjectId);if(!record||!confirm(`Excluir permanentemente o projeto salvo “${record.name}”?`))return;writeLocalProjects(readLocalProjects().filter(p=>p.id!==record.id));if(currentLocalProjectId===record.id){currentLocalProjectId=null;$('#docName').textContent='Sem título'}selectedLocalProjectId=null;$('#localProjectName').value='';updateLocalProjectList()};  function imageToBase64(image){let binary='';for(let i=0;i<image.data.length;i+=32768)binary+=String.fromCharCode(...image.data.subarray(i,i+32768));return btoa(binary)}
  function base64ToImage(value,w,h){const binary=atob(value);if(binary.length!==w*h*4)throw new Error('Dados de camada inválidos.');const data=new Uint8ClampedArray(binary.length);for(let i=0;i<binary.length;i++)data[i]=binary.charCodeAt(i);return new ImageData(data,w,h)}
  $('#saveProjectBtn').onclick=()=>{const project=makeProjectData();const blob=new Blob([JSON.stringify(project)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='meu-projeto.mirkonpixl';a.click();markProjectSaved(project);setTimeout(()=>URL.revokeObjectURL(url),1000)};
  $('#loadProjectBtn').onclick=()=>$('#projectInput').click();$('#projectInput').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const p = JSON.parse(await file.text());
    if (p.format !== 'MirkonPixlWeb' || !Number.isInteger(p.width) || !Number.isInteger(p.height) || p.width < 1 || p.height < 1 || p.width > 512 || p.height > 512 || !Array.isArray(p.frames) || !p.frames.length) {
      throw new Error('O arquivo não é um projeto Mirkon Pixl válido.');
    }
    const fallback = p.layers || [{ name: 'Camada 1', visible: true, opacity: 1 }];
    const nextFrames = p.frames.map(f => {
      const meta = (f.meta || fallback).map(l => ({
        name: String(l.name || 'Camada'),
        visible: l.visible !== false,
        opacity: Math.max(0, Math.min(1, Number.isFinite(Number(l.opacity)) ? Number(l.opacity) : 1)),
        locked: !!l.locked
      }));
      if (!Array.isArray(f.layers) || f.layers.length !== meta.length) {
        throw new Error('A estrutura de camadas do projeto está inconsistente.');
      }
      return { meta, layers: f.layers.map(b64 => base64ToImage(b64, p.width, p.height)), skeleton: copyPose(f.skeleton) };
    });
    if (!confirmUnsavedChanges('abrir outro projeto')) return;
    storeActive();
    frames = nextFrames;
    activeFrame = activeLayer = 0;
    layers = frames[0].meta;
    canvas.width = composite.width = p.width;
    canvas.height = composite.height = p.height;
    ctx.putImageData(activeImage(), 0, 0);
    $('#widthInput').value = p.width;
    $('#heightInput').value = p.height;
    $('#fps').value = p.fps || 8;
    $('#primaryColor').value = p.primaryColor || '#a7f36b';
    $('#secondaryColor').value = p.secondaryColor || '#17191d';
    $('#docName').textContent = file.name;
    currentLocalProjectId = null;
    undo = [];
    redo = [];
    selection = null;
    drawSelection();
    setZoom(Math.min(12, Math.max(2, Math.floor(480 / Math.max(p.width, p.height)))));
    renderLayers();
    renderComposite();
    renderFrames();
    markProjectSaved();
    $('#localProjectsDialog').close();
  } catch (err) {
    alert(`Não foi possível abrir o projeto: ${err.message}`);
  } finally {
    e.target.value = '';
  }
  };
  function decodeGif(bytes){let p=6;const u16=()=>{const v=bytes[p]|bytes[p+1]<<8;p+=2;return v},w=u16(),h=u16(),packed=bytes[p++],bg=bytes[p++];p++;if(w<1||h<1||w>512||h>512)throw new Error('A animação precisa ter até 512 × 512 pixels.');const readPalette=n=>{const a=[];for(let i=0;i<n;i++)a.push([bytes[p++],bytes[p++],bytes[p++]]);return a},global=packed&128?readPalette(1<<((packed&7)+1)):null;let control={delay:10,disposal:0,transparent:false,index:0},previous=null,restore=null,canvasData=new Uint8ClampedArray(w*h*4),result=[],delays=[];const blocks=()=>{const out=[];while(p<bytes.length){const n=bytes[p++];if(!n)break;for(let i=0;i<n&&p<bytes.length;i++)out.push(bytes[p++])}return new Uint8Array(out)};while(p<bytes.length){const marker=bytes[p++];if(marker===0x3b)break;if(marker===0x21){const label=bytes[p++];if(label===0xf9){const n=bytes[p++];if(n<4)throw new Error('Controle GIF inválido.');const flags=bytes[p++];control={disposal:(flags>>2)&7,delay:u16(),transparent:!!(flags&1),index:bytes[p++]};p++}else{while(p<bytes.length){const n=bytes[p++];if(!n)break;p+=n}}continue}if(marker!==0x2c)throw new Error('Estrutura GIF inválida.');const left=u16(),top=u16(),fw=u16(),fh=u16(),flags=bytes[p++],local=flags&128?readPalette(1<<((flags&7)+1)):null,palette=local||global;if(!palette)throw new Error('A animação não contém paleta de cores.');const min=bytes[p++],compressed=blocks();let bit=0,size=min+1,next=(1<<min)+2,dict=[];const reset=()=>{dict=Array.from({length:1<<min},(_,i)=>[i]);dict[(1<<min)]=null;dict[(1<<min)+1]=null;size=min+1;next=(1<<min)+2};reset();const readCode=()=>{if(bit+size>compressed.length*8)return -1;let code=0;for(let b=0;b<size;b++,bit++)code|=((compressed[bit>>3]>>(bit&7))&1)<<b;return code};let prev=null,indices=[],code;while((code=readCode())>=0){if(code===(1<<min)){reset();prev=null;continue}if(code===(1<<min)+1)break;let entry;if(code<next&&dict[code])entry=dict[code];else if(code===next&&prev)entry=prev.concat(prev[0]);else break;for(const v of entry)indices.push(v);if(prev&&next<4096){dict[next++]=prev.concat(entry[0]);if(next===(1<<size)&&size<12)size++}prev=entry}if(previous){if(previous.disposal===2){for(let y=previous.top;y<previous.top+previous.height;y++)for(let x=previous.left;x<previous.left+previous.width;x++){if(x<0||y<0||x>=w||y>=h)continue;canvasData.fill(0,(y*w+x)*4,(y*w+x)*4+4)}}else if(previous.disposal===3&&restore)canvasData.set(restore)}const before=control.disposal===3?new Uint8ClampedArray(canvasData):null;let raster=indices;if(flags&64){raster=new Array(fw*fh);let at=0;for(const [rowStart,step] of [[0,8],[4,8],[2,4],[1,2]])for(let y=rowStart;y<fh;y+=step)for(let x=0;x<fw;x++)raster[y*fw+x]=indices[at++]}for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){const colorIndex=raster[y*fw+x];if(colorIndex===undefined||control.transparent&&colorIndex===control.index)continue;const color=palette[colorIndex];if(!color)continue;const dx=left+x,dy=top+y;if(dx<0||dy<0||dx>=w||dy>=h)continue;const q=(dy*w+dx)*4;canvasData[q]=color[0];canvasData[q+1]=color[1];canvasData[q+2]=color[2];canvasData[q+3]=255}result.push(new ImageData(new Uint8ClampedArray(canvasData),w,h));delays.push(control.delay);previous={left,top,width:fw,height:fh,disposal:control.disposal};restore=before;control={delay:10,disposal:0,transparent:false,index:0};if(result.length>=300)break}if(!result.length)throw new Error('Não encontrei quadros na animação.');return {width:w,height:h,frames:result,delays}}
  $('#openBtn').onclick=()=>$('#fileInput').click();$('#fileInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;const isGif=file.type==='image/gif'||file.name.toLowerCase().endsWith('.gif');if(isGif){try{const gif=decodeGif(new Uint8Array(await file.arrayBuffer()));if(!confirmUnsavedChanges('abrir o GIF'))return;canvas.width=composite.width=gif.width;canvas.height=composite.height=gif.height;layers=[{name:'Camada 1',visible:true,opacity:1,locked:false},{name:'Fundo',visible:true,opacity:1,locked:false}];frames=gif.frames.map(image=>{const frame=newFrame();frame.layers[0]=image;return frame});activeFrame=activeLayer=0;layers=frames[0].meta;ctx.putImageData(activeImage(),0,0);const delay=gif.delays.find(v=>v>0)||10;$('#fps').value=Math.max(1,Math.min(60,Math.round(100/delay)));$('#widthInput').value=gif.width;$('#heightInput').value=gif.height;$('#docName').textContent=file.name;currentLocalProjectId=null;undo=[];redo=[];setZoom(Math.min(12,Math.max(2,Math.floor(480/Math.max(gif.width,gif.height)))));renderLayers();renderComposite();renderFrames();markProjectSaved()}catch(err){alert(`Não foi possível abrir o GIF: ${err.message}`)}finally{e.target.value=''}return}const img=new Image();img.onload=()=>{pendingImageImport={image:img,name:file.name};$('#imageImportInfo').textContent=`Imagem: ${img.naturalWidth} × ${img.naturalHeight} px`;updateImageImportOptions();$('#imageImportDialog').showModal();URL.revokeObjectURL(img.src)};img.onerror=()=>alert('Não foi possível abrir esta imagem.');img.src=URL.createObjectURL(file);e.target.value=''};
  $('#newBtn').onclick = () => {  currentLocalProjectId = null;  window.open('index.html?new', '_blank', 'noopener,noreferrer');};
  function setPlaybackIcon(playing){const button=$('#playBtn');button.innerHTML=playing?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 12 7-12 7V5Z"/></svg>';button.title=playing?'Pausar':'Reproduzir';button.setAttribute('aria-label',button.title)}
  $('#playBtn').onclick=e=>{if(playback!==null){clearTimeout(playback);playback=null;playbackTick=null;setPlaybackIcon(false);ctx.putImageData(activeImage(),0,0);renderComposite();$$('.frame').forEach((f,j)=>f.classList.toggle('active',j===activeFrame));return}storeActive();canvas.style.visibility='hidden';setPlaybackIcon(true);let i=activeFrame;renderComposite(i,false,true);playbackDirection=activeFrame===frames.length-1?-1:1;playbackTick=()=>{if(playback===null)return;if(pingPong&&frames.length>1){i+=playbackDirection;if(i>=frames.length-1){i=frames.length-1;playbackDirection=-1}else if(i<=0){i=0;playbackDirection=1}}else{i=(i+1)%frames.length}renderComposite(i,false,true);$$('.frame').forEach((f,j)=>f.classList.toggle('active',j===i));playback=setTimeout(playbackTick,1000/currentFps())};playback=setTimeout(playbackTick,1000/currentFps())};
  $('#onionBtn').onclick=()=>toggleOnionSkin();

  function updateOnionDirectionButton(){
    const button=$('#onionDirectionBtn'),previous=onionDirection==='previous';
    button.innerHTML=previous
    ?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5 7 12l7 7M7 12h13"/></svg>'
    :'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 5 7 7-7 7m7-7H4"/></svg>';
    button.title=`Onion skin: quadro ${previous?'anterior':'seguinte'} · clique para alternar`;
    button.setAttribute('aria-label',button.title);
  }
  $('#onionDirectionBtn').onclick=()=> {
    setOnionDirection(onionDirection==='previous'?'next':'previous');
  };
  updateOnionDirectionButton();
  $('#pingPongBtn').onclick=e=>{pingPong=!pingPong;e.currentTarget.classList.toggle('pingpong-active',pingPong);e.currentTarget.setAttribute('aria-pressed',String(pingPong));e.currentTarget.title=`PingPong ${pingPong?'ativado':'desativado'}`};
 
  document.addEventListener('keydown', e => {
  if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
    spaceDown = true;
    e.preventDefault();
    return;
  }
  const command = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const historyShortcut = command && (key === 'z' || key === 'y');
  const typing = document.activeElement.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color])');
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && (!historyShortcut || typing)) return;

  if (!command && !e.altKey && e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
    e.preventDefault();
    document.querySelector('#shortcutsBtn')?.click();
    return;
  }
  
  if (!command && !e.altKey && !e.shiftKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextFrame = activeFrame + (e.key === 'ArrowLeft' ? -1 : 1);
      if (nextFrame >= 0 && nextFrame < frames.length) selectFrame(nextFrame);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
    const nextLayer = activeLayer + (e.key === 'ArrowUp' ? -1 : 1);
    if (nextLayer >= 0 && nextLayer < layers.length) selectLayer(nextLayer);
    return;
    }
  }

  if (!command && !e.altKey && !e.shiftKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && !document.activeElement.isContentEditable && /^[1-9]$/.test(key)) {
    const paletteIndex = Number(key) - 1;
    if (paletteIndex < paletteValues.length) { e.preventDefault(); setPrimaryColor(paletteValues[paletteIndex]); return; }
  }

  if (!command && !e.altKey && !e.shiftKey && key === 'x') {
    $('#swapColors').click();
    return;
  }

  const map = {
    p: 'pencil',
    e: 'eraser',
    b: 'fill',
    'shift+b': 'smartFill',
    l: 'line',
    r: 'rectangle',
    c: 'circle',
    g: 'picker',
    s: 'select',
    m: 'move',
    w: 'magic',
  };

  if (!command && !e.altKey) {
    const combo = `${e.shiftKey ? 'shift+' : ''}${key}`;
    if (map[combo]) {
      setTool(map[combo]);
      return;
    }
  }

  if (command && key === 'c' && selection) { e.preventDefault(); copyToClipboard(); return; }
  if (command && key === 'x' && selection) { e.preventDefault(); cutSelection(); return; }
  if (command && key === 'v' && selectionClipboard) { e.preventDefault(); pasteSelection(); return; }
  if (command && key === 'z' && !e.shiftKey) { e.preventDefault(); if (undo.length) restoreHistoryEntry(undo.pop(),redo); }
  if (command && key === 'z' && e.shiftKey) { e.preventDefault(); if (redo.length) restoreHistoryEntry(redo.pop(),undo); }
  if (command && key === 'y') { e.preventDefault(); if (redo.length) restoreHistoryEntry(redo.pop(),undo); }
  if (command && key === 's') { e.preventDefault(); $('#saveProjectBtn').click(); }
  if (e.key === 'Escape') { selection = null; drawSelection(); }
  if (e.key === 'Delete' && selection && !layers[activeLayer].locked) {
    if (selection.rect) {
      const [x0, y0, x1, y1] = selection.rect;
      pushUndo();
      ctx.clearRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    } else if (selection.points?.length) {
      pushUndo();
      const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
      selection.points.forEach(i => im.data.fill(0, i * 4, i * 4 + 4));
      ctx.putImageData(im, 0, 0);
    }
    storeActive();
    selection = null;
    drawSelection();
    renderComposite();
    renderFrames();
  }
  const isEditable =
  ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) ||
  document.activeElement.isContentEditable;
    if (!command && !e.altKey && !isEditable) {
      if (e.key === 'Home') {
      e.preventDefault();
      if (frames.length) selectFrame(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      if (frames.length) selectFrame(frames.length - 1);
      return;
    }
    if (e.key === '+' || e.code === 'NumpadAdd' || (key === '=' && e.shiftKey)) {
      e.preventDefault();
      adjustColorBrightness('primaryColor', 0.1);
      return;
    }
    if (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
      e.preventDefault();
      adjustColorBrightness('primaryColor', -0.1);
      return;
    }
  }
  // Ctrl + Enter (ou Cmd + Enter) para Play / Pause
  if (command && e.key === 'Enter') {
    e.preventDefault();
    $('#playBtn').click();
    return;
  }

  if (!command && !e.altKey && !e.shiftKey && !isEditable) {
    // Ativar / desativar Onion Skin com 'O'
    if (key === 'o') {
      e.preventDefault();
      toggleOnionSkin();
      return;
    }

    // Direção anterior com ','
    if (e.key === ',' || e.code === 'Comma') {
      e.preventDefault();
      setOnionDirection('previous');
      return;
    }

    // Direção posterior com '.'
    if (e.key === '.' || e.code === 'Period') {
      e.preventDefault();
      setOnionDirection('next');
      return;
    }
  }
  });
  window.addEventListener('beforeunload',e=>{cancelPointerGesture();autoSaveDraft();if(JSON.stringify(makeProjectData())!==lastSavedProjectSnapshot){e.preventDefault();e.returnValue=''}});
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    if (drawing || panning || !previousTool) return;
    setTool(previousTool);
  });
  document.addEventListener('keyup', e => {
    if (e.code === 'Space') spaceDown = false;
  });
  window.addEventListener('pointerup',()=>{strokeErase=false;activeCanvasPointerId=activeNavigatorPointerId=null});
  window.addEventListener('pointercancel',cancelPointerGesture);
  window.addEventListener('blur',cancelPointerGesture);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelPointerGesture();autoSaveDraft()}});
  $$('dialog').forEach(dialog=>{
    dialog.addEventListener('cancel',cancelPointerGesture);
    dialog.addEventListener('close',cancelPointerGesture);
    dialog.addEventListener('click',e=>{if(e.target===dialog){cancelPointerGesture();dialog.close()}});
  });

  document.addEventListener('change', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'checkbox') {
      e.target.blur();
    }
  });



  let pendingImageImport=null;
  const imageImportDialog=$('#imageImportDialog'),imageFrameOptions=$('#imageFrameOptions');
  imageImportDialog.addEventListener('close',()=>{pendingImageImport=null});
  function updateImageImportOptions(){const adding=document.querySelector('input[name="imageImportMode"]:checked')?.value==='add';imageFrameOptions.disabled=!adding;const oversized=adding&&pendingImageImport&&(pendingImageImport.image.naturalWidth>canvas.width||pendingImageImport.image.naturalHeight>canvas.height);$('#imageSizeOptions').hidden=!oversized;$('#imageImportInfo').textContent=pendingImageImport?`Imagem: ${pendingImageImport.image.naturalWidth} × ${pendingImageImport.image.naturalHeight} px${oversized?` — maior que o canvas atual (${canvas.width} × ${canvas.height} px).`:''}`:''}
  document.querySelectorAll('input[name="imageImportMode"]').forEach(input=>input.addEventListener('change',updateImageImportOptions));
  $('#cancelImageImport').onclick=()=>{pendingImageImport=null;imageImportDialog.close()};
  $('#confirmImageImport').onclick=()=>{if(!pendingImageImport)return;const {image,name}=pendingImageImport,mode=document.querySelector('input[name="imageImportMode"]:checked').value,frameMode=document.querySelector('input[name="imageFrameMode"]:checked').value,expandImage=mode==='add'&&!$('#imageSizeOptions').hidden&&document.querySelector('input[name="imageSizeMode"]:checked').value==='expand';if((mode==='replace'||expandImage)&&(image.naturalWidth>512||image.naturalHeight>512)){alert('A imagem precisa ter até 512 × 512 pixels.');return}if(mode==='replace'&&!confirmUnsavedChanges('substituir o projeto pela imagem importada'))return;if(expandImage)expandDocumentToFit(image.naturalWidth,image.naturalHeight);
    if(mode==='replace'){const w=image.naturalWidth,h=image.naturalHeight;canvas.width=composite.width=w;canvas.height=composite.height=h;layers=[{name:'Camada 1',visible:true,opacity:1,locked:false}];frames=[newFrame()];frames[0].layers[0]=(()=>{const temp=document.createElement('canvas');temp.width=w;temp.height=h;const t=temp.getContext('2d');t.drawImage(image,0,0);return t.getImageData(0,0,w,h)})();activeFrame=activeLayer=0;layers=frames[0].meta;ctx.putImageData(activeImage(),0,0);$('#widthInput').value=w;$('#heightInput').value=h;$('#docName').textContent=name;currentLocalProjectId=null;undo=[];redo=[];selection=null;setZoom(Math.min(12,Math.max(2,Math.floor(480/Math.max(w,h)))));renderLayers();renderComposite();renderFrames();markProjectSaved()}
    else{const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;const t=temp.getContext('2d');t.drawImage(image,0,0);if(frameMode==='new'){pushStructureUndo();const frame=newFrame();frame.layers[activeLayer]=t.getImageData(0,0,canvas.width,canvas.height);frames.splice(activeFrame+1,0,frame);selectFrame(activeFrame+1)}else{pushUndo();ctx.drawImage(temp,0,0);storeActive();renderComposite();renderFrames()}}
    pendingImageImport=null;imageImportDialog.close()};
  let pendingSpriteSheet=null;
  const sheetDialog=$('#sheetDialog'),sheetW=$('#sheetFrameW'),sheetH=$('#sheetFrameH'),sheetGapX=$('#sheetSpacingX'),sheetGapY=$('#sheetSpacingY'),sheetPreview=$('#sheetPreview');
  sheetDialog.addEventListener('close',()=>{pendingSpriteSheet=null});
  function getSheetRects(fw,fh,gapX,gapY){if(!pendingSpriteSheet||!Number.isInteger(fw)||!Number.isInteger(fh)||!Number.isInteger(gapX)||!Number.isInteger(gapY)||fw<1||fh<1||gapX<0||gapY<0)return[];const rects=[],stepX=fw+gapX,stepY=fh+gapY;for(let y=0;y+fh<=pendingSpriteSheet.height;y+=stepY)for(let x=0;x+fw<=pendingSpriteSheet.width;x+=stepX)rects.push({x,y,width:fw,height:fh});return rects}
  function hasVisiblePixels(data){for(let a=3;a<data.length;a+=4)if(data[a])return true;return false}
  function drawSheetPreview(rects,fw,fh){const image=pendingSpriteSheet?.image;if(!image)return;const scale=Math.min(1,620/image.naturalWidth,280/image.naturalHeight),w=Math.max(1,Math.round(image.naturalWidth*scale)),h=Math.max(1,Math.round(image.naturalHeight*scale));sheetPreview.width=w;sheetPreview.height=h;const p=sheetPreview.getContext('2d');p.clearRect(0,0,w,h);p.imageSmoothingEnabled=false;p.drawImage(image,0,0,w,h);p.lineWidth=1;p.strokeStyle='#a7f36b';for(const r of rects.slice(0,300)){const x=r.x*w/image.naturalWidth,y=r.y*h/image.naturalHeight,rw=r.width*w/image.naturalWidth,rh=r.height*h/image.naturalHeight;p.strokeRect(Math.round(x)+.5,Math.round(y)+.5,Math.max(1,Math.round(rw)-1),Math.max(1,Math.round(rh)-1))}if(rects.length>300){p.fillStyle='rgba(17,19,22,.78)';p.fillRect(0,0,w,24);p.fillStyle='#fff';p.font='12px sans-serif';p.fillText('Prévia limitada aos primeiros 300 recortes',8,16)}}
  function updateSheetCount(){if(!pendingSpriteSheet)return;const fw=+sheetW.value,fh=+sheetH.value,gapX=+sheetGapX.value,gapY=+sheetGapY.value,skip=$('#skipEmptyFrames').checked,mode=document.querySelector('input[name="sheetDestination"]:checked').value,valid=[fw,fh,gapX,gapY].every(Number.isInteger)&&fw>0&&fh>0&&gapX>=0&&gapY>=0,rects=valid?getSheetRects(fw,fh,gapX,gapY):[];drawSheetPreview(rects,fw,fh);const total=rects.length;let empty=0;if(total&&total<=300&&skip&&fw<=512&&fh<=512){const scratch=document.createElement('canvas');scratch.width=fw;scratch.height=fh;const sc=scratch.getContext('2d',{willReadFrequently:true});for(const r of rects){sc.clearRect(0,0,fw,fh);sc.drawImage(pendingSpriteSheet.image,r.x,r.y,fw,fh,0,0,fw,fh);if(!hasVisiblePixels(sc.getImageData(0,0,fw,fh).data))empty++}}const count=total-empty,stepX=fw+gapX,stepY=fh+gapY,cols=stepX>0?Math.floor((pendingSpriteSheet.width+gapX)/stepX):0,rows=stepY>0?Math.floor((pendingSpriteSheet.height+gapY)/stepY):0,usedW=cols?((cols-1)*stepX+fw):0,usedH=rows?((rows-1)*stepY+fh):0,startInput=$('#sheetStartFrame'),destinationInfo=$('#sheetDestinationInfo'),start=Math.floor(+startInput.value),oversized=mode!=='replace'&&(fw>canvas.width||fh>canvas.height),insertValid=mode==='replace'||(Number.isInteger(start)&&start>=1&&start<=(mode==='merge'?frames.length:frames.length+1));startInput.disabled=mode==='replace';startInput.max=frames.length+1;$('#sheetSizeOptions').hidden=!oversized;destinationInfo.textContent=mode==='replace'?'Os frames atuais serão substituídos.':mode==='merge'&&!oversized?`Os ${count} quadro(s) serão colocados na camada atual, a partir do frame ${start||1}. Se faltarem frames, novos serão criados.`:oversized?`Os recortes (${fw} × ${fh} px) são maiores que o canvas atual (${canvas.width} × ${canvas.height} px). Escolha expandir ou cortar.`:`Os ${count} quadro(s) serão inseridos a partir do frame ${start||1}; use ${frames.length+1} para adicionar ao final. Recortes menores serão alinhados ao canto superior esquerdo e completados com transparência.`;$('#sheetCountInfo').textContent=total?`${cols} colunas × ${rows} linhas: ${count} quadro(s) incluído(s)${skip?`, ${empty} vazio(s) ignorado(s)`:''}.${pendingSpriteSheet.width>usedW||pendingSpriteSheet.height>usedH?' Sobras nas bordas serão ignoradas.':''}${total>300?' O limite é 300 recortes por importação.':''}`:'Informe dimensões e espaçamentos válidos para os quadros.';$('#sheetImportBtn').disabled=!count||fw>512||fh>512||total>300||!insertValid}
  $$('[data-sheet-size]').forEach(button => button.addEventListener('click', () => {const [w, h] = button.dataset.sheetSize.split(',').map(Number);sheetW.value = w;sheetH.value = h;updateSheetCount();}));
  $('#openSheetBtn').onclick=()=>$('#sheetInput').click();
  $('#sheetInput').onchange=e=>{const file=e.target.files[0];if(!file)return;const img=new Image();img.onload=()=>{pendingSpriteSheet={image:img,width:img.naturalWidth,height:img.naturalHeight,name:file.name};$('#sheetSizeInfo').textContent=`Imagem: ${img.naturalWidth} × ${img.naturalHeight} px`;sheetW.value=Math.min(32,img.naturalWidth);sheetH.value=Math.min(32,img.naturalHeight);sheetGapX.value=sheetGapY.value=0;$('#sheetStartFrame').value=frames.length+1;document.querySelector('input[name="sheetDestination"][value="insert"]').checked=true;updateSheetCount();sheetDialog.showModal();URL.revokeObjectURL(img.src)};img.onerror=()=>alert('Não foi possível abrir esta imagem.');img.src=URL.createObjectURL(file);e.target.value=''};
  [sheetW,sheetH,sheetGapX,sheetGapY,$('#sheetStartFrame')].forEach(input=>input.addEventListener('input',updateSheetCount));$('#skipEmptyFrames').addEventListener('change',updateSheetCount);document.querySelectorAll('input[name="sheetDestination"]').forEach(input=>input.addEventListener('change',updateSheetCount));
    document.querySelector('input[name="sheetDestination"][value="merge"]').addEventListener('change',()=>{$('#sheetStartFrame').value=activeFrame+1;updateSheetCount()});
  $('#sheetImportBtn').onclick=()=>{if(!pendingSpriteSheet)return;const fw=+sheetW.value,fh=+sheetH.value,gapX=+sheetGapX.value,gapY=+sheetGapY.value,skip=$('#skipEmptyFrames').checked,mode=document.querySelector('input[name="sheetDestination"]:checked').value,start=Math.floor(+$('#sheetStartFrame').value),oversized=fw>canvas.width||fh>canvas.height,expandSheet=mode!=='replace'&&oversized&&document.querySelector('input[name="sheetSizeMode"]:checked').value==='expand',rects=getSheetRects(fw,fh,gapX,gapY);if(!Number.isInteger(fw)||!Number.isInteger(fh)||!Number.isInteger(gapX)||!Number.isInteger(gapY)||fw>512||fh>512||rects.length>300||(mode==='insert'&&(start<1||start>frames.length+1)))return;const tiles=[],tile=document.createElement('canvas');tile.width=fw;tile.height=fh;const tileCtx=tile.getContext('2d',{willReadFrequently:true});for(const r of rects){tileCtx.clearRect(0,0,fw,fh);tileCtx.drawImage(pendingSpriteSheet.image,r.x,r.y,fw,fh,0,0,fw,fh);const image=tileCtx.getImageData(0,0,fw,fh);if(hasVisiblePixels(image.data)||!skip)tiles.push(image)}if(!tiles.length)return;if(mode==='replace'&&!confirmUnsavedChanges('substituir o projeto pelos frames importados'))return;
    if(mode==='replace'){canvas.width=composite.width=fw;canvas.height=composite.height=fh;layers=[{name:'Camada 1',visible:true,opacity:1,locked:false}];frames=tiles.map(image=>{const frame=newFrame();frame.layers[0]=image;return frame});activeFrame=activeLayer=0;layers=frames[0].meta;$('#docName').textContent=pendingSpriteSheet.name;currentLocalProjectId=null;setZoom(Math.min(12,Math.max(2,Math.floor(480/Math.max(fw,fh)))))}
    else if(mode==='merge'){
      if(start<1||start>frames.length)return;
      const layerOf=frame=>Math.min(activeLayer,frame.layers.length-1);
      if(frames.slice(start-1,start-1+tiles.length).some(f=>f.meta[layerOf(f)].locked)){alert('Há uma camada bloqueada. Desbloqueie e tente de novo.');return}
      pushStructureUndo();
      if(expandSheet){expandDocumentToFit(fw,fh);setZoom(zoom)}
      storeActive();
      tiles.forEach((image,n)=>{
        const index=start-1+n;
        if(!frames[index]){const meta=frames[index-1].meta.map(l=>({...l}));frames.push({meta,layers:meta.map(()=>new ImageData(canvas.width,canvas.height))})}
        const frame=frames[index],li=layerOf(frame);
        const base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height;
        const b=base.getContext('2d');b.putImageData(frame.layers[li],0,0);
        const sticker=document.createElement('canvas');sticker.width=fw;sticker.height=fh;
        sticker.getContext('2d').putImageData(image,0,0);
        b.drawImage(sticker,0,0);
        frame.layers[li]=b.getImageData(0,0,canvas.width,canvas.height);
      });
      activeFrame=start-1;layers=frames[activeFrame].meta;activeLayer=layerOf(frames[activeFrame]);
    }
    else{pushStructureUndo();if(expandSheet)expandDocumentToFit(fw,fh);storeActive();const targetW=canvas.width,targetH=canvas.height,meta=frames[activeFrame].meta.map(layer=>({...layer}));const inserted=tiles.map(image=>{const frame={meta:meta.map(layer=>({...layer})),layers:meta.map(()=>new ImageData(targetW,targetH))};frame.layers[0]=fitImageData(image,targetW,targetH);return frame});frames.splice(start-1,0,...inserted);activeFrame=start-1;activeLayer=0;layers=frames[activeFrame].meta}
    ctx.putImageData(activeImage(),0,0);$('#widthInput').value=canvas.width;$('#heightInput').value=canvas.height;if(mode==='replace'){undo=[];redo=[]}selection=null;pendingSpriteSheet=null;renderLayers();renderComposite();renderFrames();if(mode==='replace')markProjectSaved();sheetDialog.close()};  updateColorSwatches();renderLayers();renderFrames();renderComposite();setZoom(8);markProjectSaved();
  ['#widthInput', '#heightInput'].forEach((selector) => {$(selector).addEventListener('keydown', (e) => {if (e.key === 'Enter') {event.preventDefault();$('#resizeBtn').click();}})});

  function copyPose(pose) { return (pose || []).map(j => ({ ...j })); }
  function pose() { return frames[activeFrame].skeleton || []; }

  function drawSkeleton(frame, live) {
    if (!skel) return;
    const svg = $('#skeletonLayer'), joints = frames[frame].skeleton || [];
    svg.setAttribute('viewBox', `0 0 ${canvas.width} ${canvas.height}`);
    svg.innerHTML = '';
    if (!skel.show || !live) return;
    const line = (a, b, color, size) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      Object.entries({ x1: a.x + .5, y1: a.y + .5, x2: b.x + .5, y2: b.y + .5, stroke: color, 'stroke-width': size })
        .forEach(([k, v]) => el.setAttribute(k, v));
      svg.append(el);
    };
    joints.forEach(j => {
      const parent = joints.find(p => p.id === j.parentId);
      if (parent) line(parent, j, '#00c8ff', 2);
    });
    joints.forEach(j => line(j, j, skel.edit && j.id === skel.selected ? '#ffe600' : '#ff2bd6', 9));
  }

  function refreshSkeleton() {
    $('#skelShow').classList.toggle('on', skel.show);
    $('#skelEdit').classList.toggle('on', skel.edit);
    $('#skeletonMenuBtn').classList.toggle('editing', skel.edit);
    syncSkeletonStatus();
    if (skel.edit) clearCursorPreview();
    drawSkeleton(activeFrame, playback === null);
  }
  function changePose(joints) {
    pushStructureUndo();
    frames[activeFrame].skeleton = joints;
    skel.show = true;
    refreshSkeleton();
  }

  // MOUSE WHEEL SCROLL FRAMES
  const framesStrip = $('#frames');
  framesStrip?.addEventListener('wheel', e => {
    if (!framesStrip || framesStrip.scrollWidth <= framesStrip.clientWidth) return;

    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!delta) return;

    e.preventDefault();
    framesStrip.scrollLeft += delta;
  }, { passive: false });
 // =========

  function syncSkeletonStatus(showBlockedWarning) {
    const notice = $('#statusNotice');
    if (!notice) return;

    if (!skel.edit) {
      notice.hidden = true;
      notice.textContent = '';
      return;
    }

    notice.hidden = false;
    notice.textContent = 'Desative "Editar pose" no menu Esqueleto para desenhar.';
  } 

  function personPose() {
    // [id, parent, x, y] as parts of the canvas size
    return [
      [1, null, .50, .55], [2, 1, .50, .33], [3, 2, .50, .17],
      [4, 2, .38, .36], [5, 4, .30, .47], [6, 5, .26, .58],
      [7, 2, .62, .36], [8, 7, .70, .47], [9, 8, .74, .58],
      [10, 1, .42, .73], [11, 10, .40, .91],
      [12, 1, .58, .73], [13, 12, .60, .91]
    ].map(([id, parentId, x, y]) => ({
      id, parentId, x: Math.round(x * (canvas.width - 1)), y: Math.round(y * (canvas.height - 1))
    }));
  }

  // a joint plus everything hanging from it
  function family(joints, id) {
    const ids = new Set([id]);
    let size = 0;
    while (size !== ids.size) {
      size = ids.size;
      joints.forEach(j => { if (ids.has(j.parentId)) ids.add(j.id); });
    }
    return ids;
  }

  $('#skelShow').onclick = () => { skel.show = !skel.show; if (!skel.show) skel.edit = false; refreshSkeleton(); };
  $('#skelEdit').onclick = () => { skel.edit = !skel.edit; if (skel.edit) skel.show = true; refreshSkeleton(); };
  $('#skelPerson').onclick = () => {
    if (pose().length && !confirm('Substituir o esqueleto deste quadro?')) return;
    skel.edit = true;
    changePose(personPose());
  };
  $('#skelCopy').onclick = () => {
    const previous = frames[activeFrame - 1]?.skeleton;
    if (!previous?.length) return alert('O quadro anterior não tem esqueleto.');
    if (pose().length && !confirm('Substituir o esqueleto deste quadro?')) return;
    changePose(copyPose(previous));
  };
  $('#skelDelete').onclick = () => {
    const target = pose().find(j => j.id === skel.selected);
    if (!target) return alert('Selecione um ponto no modo "Editar pose".');
    changePose(pose().filter(j => j !== target).map(j => ({ ...j, parentId: j.parentId === target.id ? target.parentId : j.parentId })));
    skel.selected = null;
    refreshSkeleton();
  };
  $('#skelClear').onclick = () => { if (pose().length && confirm('Apagar o esqueleto deste quadro?')) changePose([]); };

  canvas.addEventListener('pointerdown', e => {
    if (!skel.edit || e.button === 1 || spaceDown || playback !== null) { syncSkeletonStatus(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    strokeErase = false; // the right click must not leave eraser mode on
    if (e.button !== 0 && e.button !== 2) return;
    const p = point(e), joints = pose();
    const reach = Math.max(.5, 8 / zoom);
    const hit = [...joints].reverse().find(j => Math.hypot(j.x - p.x, j.y - p.y) <= reach);
    if (e.button === 2) {
      if (!e.shiftKey || !hit) return;
      if (skel.selected === hit.id) skel.selected = null;
      changePose(joints.filter(j => j !== hit).map(j => ({ ...j, parentId: j.parentId === hit.id ? hit.parentId : j.parentId })));
      return;
    }
    if (e.shiftKey && !hit) {
      const id = Math.max(0, ...joints.map(j => j.id)) + 1;
      const parentId = joints.some(j => j.id === skel.selected) ? skel.selected : null;
      skel.selected = id;
      changePose([...copyPose(joints), { id, parentId, x: p.x, y: p.y }]);
      return;
    }
    skel.selected = hit?.id ?? null;
    if (hit) {
      canvas.setPointerCapture(e.pointerId);
      skel.drag = { start: p, original: copyPose(joints), ids: family(joints, hit.id), moved: false };
    }
    refreshSkeleton();
  }, true);

  canvas.addEventListener('pointermove', e => {
    if (!skel.edit || panning) return;
    e.stopImmediatePropagation();
    const drag = skel.drag;
    if (!drag) return;
    const p = point(e), dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    if (!drag.moved) {
      if (!dx && !dy) return;
      pushStructureUndo();
      drag.moved = true;
    }
    frames[activeFrame].skeleton = drag.original.map(j => drag.ids.has(j.id) ? { ...j, x: j.x + dx, y: j.y + dy } : { ...j });
    refreshSkeleton();
  }, true);

  canvas.addEventListener('pointerup', e => {
    if (!skel.edit || panning) return;
    e.stopImmediatePropagation();
    skel.drag = null;
  }, true);
  canvas.addEventListener('pointercancel', () => { skel.drag = null; });

  const skeletonControl = document.querySelector('.skeleton-control');
  const skeletonMenuBtn = document.getElementById('skeletonMenuBtn');
  const skeletonMenu = document.querySelector('.skeleton-menu');

  function positionSkeletonMenu() {
    if (!skeletonMenuBtn || !skeletonMenu) return;
    const rect = skeletonMenuBtn.getBoundingClientRect();
    skeletonMenu.style.left = `${Math.round(rect.right + 8)}px`;
    skeletonMenu.style.top = `${Math.round(rect.top)}px`;
  }

  skeletonControl?.addEventListener('mouseenter', positionSkeletonMenu);
  skeletonControl?.addEventListener('focusin', positionSkeletonMenu);
  //==================================== DROP FILE ====================================
  let droppedFile = null;
  const dropDialog = $('#dropChoiceDialog');

  function sendFileTo(inputSelector, file) {
    const input = $(inputSelector), transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
  }

  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (document.querySelector('dialog[open]')) return; // a menu is already open
    const file = [...e.dataTransfer.files].find(f => /^image\//.test(f.type) || /\.(png|jpe?g|gif|bmp)$/i.test(f.name));
    if (!file) return alert('Solte uma imagem PNG, JPG, GIF ou BMP.');
    if (file.type === 'image/gif' || /\.gif$/i.test(file.name)) return sendFileTo('#fileInput', file);
    droppedFile = file;
    $('#dropChoiceName').textContent = file.name;
    dropDialog.showModal();
  });

  function chooseDrop(inputSelector) {
    const file = droppedFile;
    droppedFile = null;
    dropDialog.close();
    if (file) sendFileTo(inputSelector, file);
  }
  $('#dropAsImage').onclick = () => chooseDrop('#fileInput');
  $('#dropAsSheet').onclick = () => chooseDrop('#sheetInput');
  $('#dropCancel').onclick = () => { droppedFile = null; dropDialog.close(); };
  dropDialog.addEventListener('close', () => { droppedFile = null; });

    $$('[data-settings-tab]').forEach(t => t.addEventListener('click', () => {
    $('#settingsOtherPage').hidden = t.dataset.settingsTab !== 'other';
  }));

  function applyMaxFps() {
    const max = Math.max(1, Math.min(60, Math.round(+$('#maxFps').value) || 60));
    $('#fps').max = max;
    if (+$('#fps').value > max) $('#fps').value = max;
    refreshFps();
    return max;
  }
    const MAX_FPS_KEY = 'dukonpixl.maxFps';
  function saveMaxFps(max) { try { localStorage.setItem(MAX_FPS_KEY, String(max)); } catch {} }

  $('#maxFps').addEventListener('input', () => { if (+$('#maxFps').value >= 1) saveMaxFps(applyMaxFps()); });
  $('#maxFps').addEventListener('change', () => { const max = applyMaxFps(); $('#maxFps').value = max; saveMaxFps(max); });

  try {
    const saved = parseInt(localStorage.getItem(MAX_FPS_KEY), 10);
    if (saved >= 1 && saved <= 60) { $('#maxFps').value = saved; applyMaxFps(); }
  } catch {}

  // AUTO PALETTE FROM ART
  let autoAddedPaletteColors = [];
  let autoPaletteSyncTimer = null;

  function collectArtColors({ syncActive = true } = {}) {
    if (syncActive && typeof storeActive === 'function') {
      storeActive();
    }

    const found = new Set();

    for (const frame of frames || []) {
      for (const layerImg of frame.layers || []) {
        const d = layerImg?.data;
        if (!d) continue;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue; // ignore fully transparent pixels
          const hex =
            '#' +
            [d[i], d[i + 1], d[i + 2]]
              .map(v => v.toString(16).padStart(2, '0'))
              .join('')
              .toLowerCase();
          found.add(hex);
        }
      }
    }

    return found;
  }

  function syncAutoPalette({ syncActive = true } = {}) {
    const toggle = $('#autoPaletteFromArt');
    if (!toggle || !toggle.checked) return;

    const artColors = collectArtColors({ syncActive });
    let changed = false;

    // 1. Remove previously auto-added colors that no longer exist anywhere in the drawing
    if (autoAddedPaletteColors.length) {
      const stillPresent = [];
      const removed = new Set();

      for (const color of autoAddedPaletteColors) {
        if (artColors.has(color)) {
          stillPresent.push(color);
        } else {
          removed.add(color);
        }
      }

      if (removed.size) {
        paletteValues = paletteValues.filter(c => !removed.has(c));
        autoAddedPaletteColors = stillPresent;
        changed = true;
      }
    }

    // 2. Add any new colors present in the drawing
    for (const color of artColors) {
      if (paletteValues.length >= 64) break;
      if (!paletteValues.includes(color)) {
        paletteValues.push(color);
        autoAddedPaletteColors.push(color);
        changed = true;
      }
    }

    if (changed && typeof renderPalette === 'function') {
      renderPalette();
    }
  }

  function scheduleAutoPaletteSync(delay = 40) {
    const toggle = $('#autoPaletteFromArt');
    if (!toggle || !toggle.checked) return;

    clearTimeout(autoPaletteSyncTimer);
    autoPaletteSyncTimer = setTimeout(() => {
      syncAutoPalette({ syncActive: true });
    }, delay);
  }

  $('#autoPaletteFromArt')?.addEventListener('change', e => {
  if (e.target.checked) {
    syncAutoPalette({ syncActive: true });
    return;
  }
  if (autoAddedPaletteColors.length) {
    const toRemove = new Set(autoAddedPaletteColors);
    paletteValues = paletteValues.filter(color => !toRemove.has(color));
    autoAddedPaletteColors = [];
    renderPalette();
  }
  });
  // ==================================================================================
  // ============ SETTINGS "OUTROS": PNG SIZE AND AUTO-SAVE ============
  const PNG_SCALE_KEY = 'mirkonpixl.pngScale', AUTOSAVE_KEY = 'mirkonpixl.autoSave', DRAFT_KEY = 'mirkonpixl.autoSaveDraft';
  function readSetting(key) { try { return localStorage.getItem(key); } catch { return null; } }
  function writeSetting(key, value) { try { localStorage.setItem(key, value); } catch {} }

  $('#settingsOtherPage').insertAdjacentHTML('beforeend', `
    <label class="max-fps-label" style="margin-top:12px">Tamanho do PNG
      <select id="pngScale" style="height:28px;border:1px solid var(--line);border-radius:4px;background:#111316;color:var(--text)">
        <option value="1">1× (original)</option>
        <option value="4">4×</option>
        <option value="8">8×</option>
      </select>
    </label>
    <label class="settings-grid-toggle" style="margin-top:12px">
      <input type="checkbox" id="autoSaveToggle"> Salvar automaticamente</label>
    <p>Guarda um rascunho neste navegador e oferece recuperar quando você voltar.</p>`);

  const pngScaleSelect = $('#pngScale'), autoSaveToggle = $('#autoSaveToggle');
  if (['1', '4', '8'].includes(readSetting(PNG_SCALE_KEY))) pngScaleSelect.value = readSetting(PNG_SCALE_KEY);
  pngScaleSelect.addEventListener('change', () => writeSetting(PNG_SCALE_KEY, pngScaleSelect.value));
  function pngScale() { return Number(pngScaleSelect.value) || 1; }
  function scaledCanvas(source, scale) {
    if (scale === 1) return source;
    const out = document.createElement('canvas');
    out.width = source.width * scale;
    out.height = source.height * scale;
    const c = out.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(source, 0, 0, out.width, out.height);
    return out;
  }

  let draftWritten = false, draftWarned = false;
  function removeDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch {} draftWritten = false; }
  function autoSaveDraft() {
    if (!autoSaveToggle.checked || drawing || panning || moveBaseImage || skel.drag) return;
    const project = makeProjectData();
    if (JSON.stringify(project) === lastSavedProjectSnapshot) { if (draftWritten) removeDraft(); return; }
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ name: $('#docName').textContent, localId: currentLocalProjectId, project }));
      draftWritten = true;
    } catch {
      if (!draftWarned) { draftWarned = true; alert('Não foi possível salvar automaticamente: o armazenamento local está cheio.'); }
    }
  }

  function restoreDraft(draft) {
    const p = draft.project;
    const nextFrames = p.frames.map(f => ({ meta: f.meta.map(l => ({ ...l })), layers: f.layers.map(b64 => base64ToImage(b64, p.width, p.height)), skeleton: copyPose(f.skeleton) }));
    frames = nextFrames;
    activeFrame = activeLayer = 0;
    layers = frames[0].meta;
    applyActiveLayerOpacity();
    canvas.width = composite.width = p.width;
    canvas.height = composite.height = p.height;
    ctx.putImageData(activeImage(), 0, 0);
    $('#widthInput').value = p.width;
    $('#heightInput').value = p.height;
    $('#fps').value = p.fps || 8;
    $('#primaryColor').value = p.primaryColor;
    $('#secondaryColor').value = p.secondaryColor;
    $('#docName').textContent = draft.name;
    currentLocalProjectId = draft.localId;
    setZoom(Math.min(12, Math.max(2, Math.floor(480 / Math.max(p.width, p.height)))));
    renderLayers();
    renderComposite();
    renderFrames();
    lastSavedProjectSnapshot = null; // restored work still counts as not saved
    draftWritten = true;
  }

  autoSaveToggle.checked = readSetting(AUTOSAVE_KEY) === 'on';
  autoSaveToggle.addEventListener('change', () => {
    writeSetting(AUTOSAVE_KEY, autoSaveToggle.checked ? 'on' : 'off');
    if (autoSaveToggle.checked) autoSaveDraft(); else removeDraft();
  });
  setInterval(autoSaveDraft, 3000);

  const openedByNewButton = new URLSearchParams(location.search).has('new');
  if (openedByNewButton) { try { history.replaceState(null, '', location.pathname); } catch {} }
  else if (autoSaveToggle.checked && readSetting(DRAFT_KEY)) {
    setTimeout(() => {
      try {
        const draft = JSON.parse(readSetting(DRAFT_KEY));
        if (confirm(`Recuperar o desenho não salvo “${draft.name}”?`)) restoreDraft(draft);
        else removeDraft();
      } catch (err) {
        alert(`Não foi possível recuperar o rascunho: ${err.message}`);
      }
    }, 100);
  }

  // BIG BOX ENDING
})();


const shortcutGroups = [
  {
    title: 'Ferramentas',
    items: [
      { keys: ['P'], label: 'Lápis' },
      { keys: ['E'], label: 'Borracha' },
      { keys: ['B'], label: 'Preencher (Balde)' },
      { keys: ['Shift', 'B'], label: 'Preenchimento inteligente' },
      { keys: ['L'], label: 'Linha' },
      { keys: ['R'], label: 'Retângulo' },
      { keys: ['C'], label: 'Círculo' },
      { keys: ['G'], label: 'Conta-gotas' },
      { keys: ['S'], label: 'Seleção' },
      { keys: ['M'], label: 'Mover' },
      { keys: ['W'], label: 'Varinha mágica' },
      { keys: ['Shift'], label: 'Faz formas perfeitas (quadrado, círculo, linha reta)' },
      { keys: ['Tab'], label: 'Alterna entre ferramentas de desenho' },
    ],
  },
  {
    title: 'Navegação, Quadros e Camadas',
    items: [
      { keys: ['←', '→'], label: 'Quadros anterior / seguinte' },
      { keys: ['↑', '↓'], label: 'Camada anterior / seguinte' },
      { keys: ['O'], label: 'Ativar / desativar Onion Skin' },
      { keys: [','], label: 'Onion Skin: quadro anterior' },
      { keys: ['.'], label: 'Onion Skin: quadro seguinte' },
      { keys: ['Ctrl', 'Enter'], label: 'Reproduzir / Pausar animação' },
      { keys: ['Space', '+', 'Arrastar'], label: 'Mover visualização (Pan)' },
    ],
  },
  {
    title: 'Edição e Projeto',
    items: [
      { keys: ['Ctrl', 'Z'], label: 'Desfazer' },
      { keys: ['Ctrl', 'Y'], label: 'Refazer' },
      { keys: ['Ctrl', 'Shift', 'Z'], label: 'Refazer' },
      { keys: ['Ctrl', 'C'], label: 'Copiar seleção' },
      { keys: ['Ctrl', 'X'], label: 'Recortar seleção' },
      { keys: ['Ctrl', 'V'], label: 'Colar seleção' },
      { keys: ['Ctrl', 'S'], label: 'Salvar projeto' },
      { keys: ['Delete'], label: 'Apagar área selecionada' },
      { keys: ['Esc'], label: 'Cancelar seleção' },
      { keys: ['?'], label: 'Abrir este menu de atalhos' },
    ],
  },
  {
    title: 'Cores e Paleta',
    items: [
      { keys: ['X'], label: 'Trocar cor primária e secundária' },
      { keys: ['+'], label: 'Clarear cor principal' },
      { keys: ['-'], label: 'Escurecer cor principal' },
      { keys: ['1', '–', '9'], label: 'Selecionar cor da paleta' },
    ],
  },
];

function renderShortcutsMenu() {
const host = document.querySelector('#shortcutsList');
if (!host) return;
host.innerHTML = shortcutGroups
  .map(
    (group) => `
    <div class="shortcuts-group">
      <div class="shortcuts-group-title">${group.title}</div>
      ${group.items
        .map(
          (item) => `
        <div class="shortcut-row">
          <span>${item.label}</span>
          <span class="shortcut-keys">${item.keys.map((k) => `<span class="kbd">${k}</span>`).join('')}</span>
        </div>
      `
        )
        .join('')}
    </div>
  `
  )
  .join('');
}

const shortcutsDialog = document.querySelector('#shortcutsDialog');
document.querySelector('#shortcutsBtn')?.addEventListener('click', () => {
  renderShortcutsMenu();
  shortcutsDialog?.showModal();
});
document.querySelector('#closeShortcutsBtn')?.addEventListener('click', () => shortcutsDialog?.close());
shortcutsDialog?.addEventListener('click', (e) => {
  if (e.target === shortcutsDialog) shortcutsDialog.close();
});

function syncResizeState() {
  const canvas = document.querySelector('#canvas');
  const widthInput = document.querySelector('#widthInput');
  const heightInput = document.querySelector('#heightInput');
  const width = Number(widthInput.value);
  const height = Number(heightInput.value);
  const valid = Number.isInteger(width) && Number.isInteger(height) && width >= 1 && height >= 1 && width <= 512 && height <= 512;
  document.querySelector('#resizeBtn').disabled = !valid || (width === canvas.width && height === canvas.height);
}

document.querySelector('#widthInput').addEventListener('input', syncResizeState);
document.querySelector('#heightInput').addEventListener('input', syncResizeState);

document.querySelectorAll('.size-presets button').forEach(btn => {
  btn.addEventListener('click', () => {
    const [width, height] = btn.dataset.size.split(',').map(Number);
    document.querySelector('#widthInput').value = width;
    document.querySelector('#heightInput').value = height;
    syncResizeState();
  });
});

document.querySelectorAll('.anchor-option').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.anchor-option').forEach(option => {
      const active = option === button;
      option.classList.toggle('active', active);
      option.setAttribute('aria-pressed', String(active));
    });
});
});