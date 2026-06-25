let tela='home',config={},fotos=[],tirando=false,ultimoQr='',printChoice=false,qrTimeout=null,molduraImg=null;
const video=document.getElementById('video'),originalCanvas=document.getElementById('originalCanvas'),finalCanvas=document.getElementById('finalCanvas'),preview=document.getElementById('preview'),contador=document.getElementById('contador'),badge=document.getElementById('badge'),touch=document.getElementById('touchOverlay'),qrBox=document.getElementById('qrBox'),qrTimer=document.getElementById('qrTimer');

function ir(id){
  if(tirando)return;
  clearTimeout(qrTimeout);
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  tela=id;
}

async function carregar(){
  config=await(await fetch('/api/config')).json();
  document.getElementById('evento').value=config.evento||'';
  document.getElementById('senhaAdmin').value=config.senhaAdmin||'1234';
  document.getElementById('usarMoldura').checked=config.usarMoldura!==false;
  document.getElementById('impressaoHabilitada').checked=config.impressaoHabilitada!==false;
  document.getElementById('perguntarImpressao').checked=config.perguntarImpressaoAntes!==false;
  document.getElementById('autoPrint').checked=!!config.autoPrint;
  document.getElementById('copias').value=String(config.copias||1);
  document.getElementById('qrHabilitado').checked=config.qrHabilitado!==false;
  document.getElementById('qrAutomatico').checked=config.qrAutomatico!==false;
  document.getElementById('qrTempo').value=String(config.qrTempo||0);
  document.getElementById('contagem').value=String(config.contagem||5);
  updateFormatoButtons();
  await carregarMolduras();
  let info=await(await fetch('/api/info')).json();
  document.getElementById('server').textContent=info.ip+':3001';
  await carregarRelatorio();
  await carregarCameras();
}

async function carregarRelatorio(){
  try{
    const r=await(await fetch('/api/relatorio')).json();
    document.getElementById('relFotos').textContent=r.fotos||0;
    document.getElementById('relImpressoes').textContent=r.impressoes||0;
  }catch(e){}
}


async function carregarMolduras(){
  const lista=await(await fetch('/api/molduras')).json();
  const sel=document.getElementById('molduraAtiva');
  sel.innerHTML='<option value="">Sem moldura</option>';
  lista.forEach(m=>{
    const opt=document.createElement('option');
    opt.value=m.nome; opt.textContent=m.nome;
    sel.appendChild(opt);
  });
  sel.value=config.molduraAtiva||'';
  await loadMolduraImage();
}

async function loadMolduraImage(){
  molduraImg=null;
  if(!config.molduraAtiva || config.usarMoldura===false) return;
  molduraImg=new Image();
  molduraImg.src='/Molduras/'+encodeURIComponent(config.molduraAtiva)+'?t='+Date.now();
  await new Promise(resolve=>{molduraImg.onload=resolve;molduraImg.onerror=resolve;});
}

async function pedirSenhaConfig(){
  try{
    await carregar();
  }catch(e){
    console.log(e);
  }

  ir('config');
}

document.getElementById('uploadMoldura').addEventListener('change', async e=>{
  const file=e.target.files[0];
  if(!file)return;
  const form=new FormData();
  form.append('moldura',file,file.name);
  const data=await(await fetch('/api/upload-moldura',{method:'POST',body:form})).json();
  if(data.ok){
    config.molduraAtiva=data.nome;
    config.usarMoldura=true;
    await carregarMolduras();
    alert('Moldura inserida.');
  }
});

document.getElementById('molduraAtiva').addEventListener('change', async e=>{
  config.molduraAtiva=e.target.value;
  await loadMolduraImage();
});

function setFormato(f){
  config.modelo=f;
  updateFormatoButtons();
}

function updateFormatoButtons(){
  document.querySelectorAll('[data-modelo]').forEach(b=>b.classList.toggle('active',b.dataset.modelo===(config.modelo||'10x15v')));
}

async function salvarConfig(){
  config.evento=document.getElementById('evento').value||'EVENTO OFFLINE';
  config.senhaAdmin=document.getElementById('senhaAdmin').value||'1234';
  config.usarMoldura=document.getElementById('usarMoldura').checked;
  config.molduraAtiva=document.getElementById('molduraAtiva').value||'';
  config.impressaoHabilitada=document.getElementById('impressaoHabilitada').checked;
  config.perguntarImpressaoAntes=document.getElementById('perguntarImpressao').checked;
  config.autoPrint=document.getElementById('autoPrint').checked;
  config.copias=Number(document.getElementById('copias').value||1);
  config.qrHabilitado=document.getElementById('qrHabilitado').checked;
  config.qrAutomatico=document.getElementById('qrAutomatico').checked;
  config.qrTempo=Number(document.getElementById('qrTempo').value||0);
  config.contagem=Number(document.getElementById('contagem').value||5);
  await fetch('/api/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(config)});
  await loadMolduraImage();
  alert('Configurações salvas.');
  ir('home');
}

async function limpar(){
  alert('Para segurança, apague manualmente na pasta Eventos do computador.');
}

function setPrint(v){
  printChoice=v;
  document.getElementById('choiceYes').classList.toggle('active',v);
  document.getElementById('choiceNo').classList.toggle('active',!v);
}

document.addEventListener('keydown',async e=>{
  const tag=document.activeElement?.tagName?.toLowerCase();
  if(tag==='input'||tag==='select')return;

  if(e.key==='F1'){e.preventDefault();pedirSenhaConfig();return;}

  if(tela==='printAsk' && (e.key==='ArrowRight'||e.key==='ArrowLeft')){
    e.preventDefault(); setPrint(e.key==='ArrowLeft'); return;
  }

  if(e.key==='Enter'){
    e.preventDefault();
    if(tela==='home')preparar();
    else if(tela==='printAsk')iniciarFluxo();
    else if(tela==='camera')sessao();
    else if(tela==='previewScreen')confirmar();
    else if(tela==='qrScreen')finalizar();
  }

  if(e.key==='ArrowLeft'){
    e.preventDefault();
    if(tela==='camera')ir('home');
    else if(tela==='previewScreen')ir('camera');
    else if(tela==='qrScreen')ir('previewScreen');
    else if(tela==='config')ir('home');
  }

  if(e.key==='Escape'){e.preventDefault();ir('home');}
});

async function preparar(){
  await carregar();
  const impressaoOn=config.impressaoHabilitada!==false;
  if(impressaoOn && config.perguntarImpressaoAntes!==false){
    setPrint(false);
    ir('printAsk');
  } else {
    printChoice=impressaoOn && !!config.autoPrint;
    iniciarFluxo();
  }
}

async function iniciarFluxo(){

  ir('camera');

  badge.textContent='1/'+totalFotos();

  touch.style.display='block';

}
function espera(ms){return new Promise(r=>setTimeout(r,ms));}
function totalFotos(){return config.modelo==='tirinha4'?4:config.modelo==='tirinha3'?3:1;}

async function sessao(){
  if(tirando)return;
  tirando=true; touch.style.display='none'; fotos=[];
  const total=totalFotos();
  for(let i=1;i<=total;i++){
    badge.textContent=i+'/'+total;
    ir('msg2'); await espera(900); ir('camera'); touch.style.display='none';
    await contagem(); fotos.push(capturar()); await espera(350);
  }
  ir('msg1'); await espera(1200);
  montarArte();
  preview.src=finalCanvas.toDataURL('image/png',1);
  tirando=false;
  ir('previewScreen');

  setTimeout(()=>{
    if(tela==='previewScreen'){
      confirmar();
    }
  },5000);
}

async function contagem(){
  for(let n=Number(config.contagem||5);n>=1;n--){contador.textContent=n;await espera(850);}
  contador.textContent='📸'; await espera(350); contador.textContent='';
}

function capturar(){
  const c=document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  const ctx=c.getContext('2d');
  const vr=video.videoWidth/video.videoHeight,tr=c.width/c.height;
  let sx=0,sy=0,sw=video.videoWidth,sh=video.videoHeight;
  if(vr>tr){sh=video.videoHeight;sw=sh*tr;sx=(video.videoWidth-sw)/2}
  else{sw=video.videoWidth;sh=sw/tr;sy=(video.videoHeight-sh)/2}
  ctx.save();ctx.translate(c.width,0);ctx.scale(-1,1);
  ctx.drawImage(video,sx,sy,sw,sh,0,0,c.width,c.height);
  ctx.restore();
  return c;
}

function drawCoverPhoto(ctx,img,x,y,w,h){
  const ir=img.width/img.height, tr=w/h;
  let sx=0,sy=0,sw=img.width,sh=img.height;
  if(ir>tr){sh=img.height;sw=sh*tr;sx=(img.width-sw)/2}
  else{sw=img.width;sh=sw/tr;sy=(img.height-sh)/2}
  ctx.drawImage(img,sx,sy,sw,sh,x,y,w,h);
}

function montarArte(){
  const modelo=config.modelo||'10x15v';
  const total=totalFotos();

  if(modelo==='10x15v'){
    originalCanvas.width=2400; originalCanvas.height=3600;
    finalCanvas.width=2400; finalCanvas.height=3600;
    const o=originalCanvas.getContext('2d'), f=finalCanvas.getContext('2d');
    o.fillStyle='#fff'; o.fillRect(0,0,1200,1800);
    f.fillStyle='#fff'; f.fillRect(0,0,1200,1800);
    drawCoverPhoto(o,fotos[0],0,0,1200,1800);
    drawCoverPhoto(f,fotos[0],0,0,1200,1800);
  } else {
    originalCanvas.width=800; originalCanvas.height=1800;
    finalCanvas.width=800; finalCanvas.height=1800;
    const o=originalCanvas.getContext('2d'), f=finalCanvas.getContext('2d');
    o.fillStyle='#fff'; o.fillRect(0,0,800,1800);
    f.fillStyle='#fff'; f.fillRect(0,0,800,1800);
    const margin=55,top=65,gap=total===4?24:34,h=total===4?315:430;
    for(let i=0;i<total;i++){
      drawCoverPhoto(o,fotos[i],margin,top+i*(h+gap),800-margin*2,h);
      drawCoverPhoto(f,fotos[i],margin,top+i*(h+gap),800-margin*2,h);
    }
  }

  if(config.usarMoldura!==false && molduraImg && molduraImg.complete && config.molduraAtiva){
    const f=finalCanvas.getContext('2d');
    f.drawImage(molduraImg,0,0,finalCanvas.width,finalCanvas.height);
  }
}

function refazer(){fotos=[];ir('camera');touch.style.display='block';}

async function confirmar(){
  const originalData=originalCanvas.toDataURL('image/png',1);
  const finalData=finalCanvas.toDataURL('image/png',1);

  const res=await fetch('/api/salvar-fotos',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({original:originalData,final:finalData})
  });
  const data=await res.json();
  ultimoQr=data.qr;

  const impressaoOn=config.impressaoHabilitada!==false;
  if(impressaoOn && (printChoice || config.autoPrint)) imprimir();

  if(config.qrHabilitado!==false && config.qrAutomatico!==false) mostrarQr();
  else finalizar();
}

function mostrarQr(){

  if(!ultimoQr){
    setTimeout(mostrarQr,400);
    return;
  }

  qrBox.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:18px;padding:20px;">
      <div style="font-size:42px;font-weight:900;color:white;">JEAN CARLOS</div>
      <div style="font-size:24px;color:#cccccc;">FOTOGRAFIA</div>
      <div style="font-size:32px;font-weight:900;color:#56d83c;">ESCANEIE O QR CODE</div>
      <div style="font-size:20px;color:white;">PARA BAIXAR SUA FOTO</div>

      <img src="${ultimoQr}" style="width:460px;max-width:90vw;background:white;padding:15px;border-radius:25px;">

      <button onclick="finalizar()" style="background:#56d83c;color:#000;border:none;border-radius:15px;padding:18px 45px;font-size:28px;font-weight:bold;cursor:pointer;">
        NOVA FOTO
      </button>
    </div>
  `;

  qrTimer.textContent='';
  ir('qrScreen');
  const tempo = Number(config.qrTempo || 20);
  if(tempo > 0){
    let restante = tempo;
    qrTimer.textContent = 'Retornando em ' + restante + ' segundos...';
    const tick = ()=>{
      restante--;
      if(tela !== 'qrScreen') return;
      if(restante <= 0){ finalizar(); return; }
      qrTimer.textContent = 'Retornando em ' + restante + ' segundos...';
      qrTimeout = setTimeout(tick,1000);
    };
    qrTimeout = setTimeout(tick,1000);
  }
}

function finalizar(){
  clearTimeout(qrTimeout);
  qrBox.innerHTML='Gerando...';
  qrTimer.textContent='';
  ir('home');
}

function cancelar(){fotos=[];ir('home');}

async function imprimir(){
  const vezes=Number(config.copias||1);
  for(let i=0;i<vezes;i++){
    const w=window.open('');
    w.document.write(`<html><body style="margin:0;background:white"><img src="${preview.src}" style="width:100%;display:block"></body></html>`);
    w.document.close();
    w.focus();
    w.print();
  }
  fetch('/api/contar-impressao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({copias:vezes})}).catch(()=>{});
}

carregar();
