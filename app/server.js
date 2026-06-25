const express = require('express');
const multer = require('multer');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = 3001;
const base = __dirname;
const eventosDir = path.join(base, 'Eventos');
const moldurasDir = path.join(base, 'Molduras');
const configPath = path.join(base, 'config.json');
const relatorioPath = (evento) => path.join(eventPaths(evento).rel, 'relatorio.json');

function sanitizeName(name) {
  return String(name || 'EVENTO_OFFLINE')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim().replace(/\s+/g, '_') || 'EVENTO_OFFLINE';
}

function getIP() {
  const nets = os.networkInterfaces();

  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {

      if (
        net.family === 'IPv4' &&
        !net.internal &&
        (
          net.address.startsWith('192.168.') ||
          net.address.startsWith('10.') ||
          net.address.startsWith('172.')
        )
      ) {
        return net.address;
      }

    }
  }

  return 'localhost';
}
function defaultConfig() {
  return {
    senhaAdmin: '1234',
    evento: 'EVENTO OFFLINE',
    modelo: '10x15v',
    contagem: 5,

    usarMoldura: true,
    molduraAtiva: '',

    impressaoHabilitada: true,
    perguntarImpressaoAntes: true,
    autoPrint: false,
    copias: 1,

    qrHabilitado: true,
    qrAutomatico: true,
    qrTempo: 0
  };
}

function readConfig() {
  try {
    if (!fs.existsSync(configPath)) fs.writeFileSync(configPath, JSON.stringify(defaultConfig(), null, 2));
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (e) {
    return defaultConfig();
  }
}

function saveConfig(data) {
  fs.writeFileSync(configPath, JSON.stringify({ ...readConfig(), ...data }, null, 2));
}

function eventPaths(evento) {
  const folder = sanitizeName(evento);
  const root = path.join(eventosDir, folder);
  const orig = path.join(root, 'Originais');
  const mold = path.join(root, 'Com_Moldura');
  const rel = path.join(root, 'Relatorio');
  fs.mkdirSync(orig, { recursive: true });
  fs.mkdirSync(mold, { recursive: true });
  fs.mkdirSync(rel, { recursive: true });
  return { root, orig, mold, rel, folder };
}

function readReport(evento) {
  const p = relatorioPath(evento);
  if (!fs.existsSync(p)) {
    const r = { evento, fotos: 0, impressoes: 0, criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString() };
    fs.writeFileSync(p, JSON.stringify(r, null, 2));
    return r;
  }
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function saveReport(evento, patch) {
  const r = { ...readReport(evento), ...patch, atualizadoEm: new Date().toISOString() };
  fs.writeFileSync(relatorioPath(evento), JSON.stringify(r, null, 2));
  return r;
}

fs.mkdirSync(eventosDir, { recursive: true });
fs.mkdirSync(moldurasDir, { recursive: true });

const uploadTmp = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024 } });

app.use(express.json({ limit: '80mb' }));
app.use(express.static(path.join(base, 'public')));
app.use('/Eventos', express.static(eventosDir));
app.use('/Molduras', express.static(moldurasDir));

app.get('/api/info', (req, res) => {
  const ip = getIP();
  res.json({
    ip,
    pc: `http://localhost:${PORT}`,
    rede: `http://${ip}:${PORT}`,
    galeria: `http://${ip}:${PORT}/galeria`
  });
});

app.get('/api/config', (req, res) => res.json(readConfig()));

app.post('/api/config', (req, res) => {
  saveConfig(req.body || {});
  eventPaths((req.body || {}).evento || readConfig().evento);
  res.json({ ok: true, config: readConfig() });
});

app.get('/api/molduras', (req, res) => {
  const files = fs.readdirSync(moldurasDir).filter(f => f.toLowerCase().endsWith('.png'));
  res.json(files.map(f => ({ nome: f, url: `/Molduras/${encodeURIComponent(f)}` })));
});

app.post('/api/upload-moldura', uploadTmp.single('moldura'), (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false });
  const safe = req.file.originalname.replace(/[^\w.\- ]/g, '_');
  const dest = path.join(moldurasDir, safe);
  fs.writeFileSync(dest, req.file.buffer);
  res.json({ ok: true, nome: safe, url: `/Molduras/${encodeURIComponent(safe)}` });
});

function saveBase64Image(dataUrl, filePath) {
  const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, '');
  fs.writeFileSync(filePath, Buffer.from(base64, 'base64'));
}

app.post('/api/salvar-fotos', async (req, res) => {
  const cfg = readConfig();
  const { original, final } = req.body || {};
  if (!original || !final) return res.status(400).json({ ok: false, erro: 'Fotos não recebidas' });

  const paths = eventPaths(cfg.evento);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const originalName = `ORIGINAL_${stamp}.png`;
  const finalName = `COM_MOLDURA_${stamp}.png`;

  const originalPath = path.join(paths.orig, originalName);
  const finalPath = path.join(paths.mold, finalName);

  console.log('SALVANDO ORIGINAL EM:', originalPath);
  console.log('SALVANDO FINAL EM:', finalPath);

  saveBase64Image(original, originalPath);
  saveBase64Image(final, finalPath);

  const r = readReport(cfg.evento);
  saveReport(cfg.evento, { fotos: (r.fotos || 0) + 1 });

  const ip = getIP();
  const finalUrl = `http://${ip}:${PORT}/Eventos/${paths.folder}/Com_Moldura/${finalName}`;
  const qr = await QRCode.toDataURL(finalUrl, { width: 720, margin: 1, errorCorrectionLevel: 'H' });

  res.json({
    ok: true,
    original: `/Eventos/${paths.folder}/Originais/${originalName}`,
    final: `/Eventos/${paths.folder}/Com_Moldura/${finalName}`,
    finalUrl,
    qr
  });
});

app.post('/api/contar-impressao', (req, res) => {
  const cfg = readConfig();
  const r = readReport(cfg.evento);
  saveReport(cfg.evento, { impressoes: (r.impressoes || 0) + Number((req.body || {}).copias || 1) });
  res.json({ ok: true });
});

app.get('/api/relatorio', (req, res) => {
  const cfg = readConfig();
  res.json(readReport(cfg.evento));
});

app.get('/galeria', (req, res) => {
  const cfg = readConfig();
  const paths = eventPaths(cfg.evento);
  const files = fs.readdirSync(paths.mold).filter(f => f.endsWith('.png')).reverse();
  const cards = files.map(f => {
    const url = `/Eventos/${paths.folder}/Com_Moldura/${f}`;
    return `<div class="card"><img src="${url}"><div class="row"><a href="${url}" download>Baixar</a><a href="${url}" target="_blank">Abrir</a></div></div>`;
  }).join('');

  res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeria</title>
  <style>body{margin:0;background:#050505;color:white;font-family:Arial;padding:25px}.top{display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap}.btn{background:white;color:#111;padding:13px 18px;border-radius:12px;text-decoration:none;font-weight:bold}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px;margin-top:25px}.card{background:#151515;border:1px solid #333;border-radius:18px;padding:10px}img{width:100%;border-radius:12px}.row{display:flex;gap:8px;margin-top:10px}.row a{flex:1;text-align:center;background:#333;color:white;text-decoration:none;padding:10px;border-radius:10px}</style>
  </head><body><div class="top"><div><h1>Galeria - ${cfg.evento}</h1><p>Fotos com moldura</p></div><a class="btn" href="/">Voltar</a></div><div class="grid">${cards}</div></body></html>`);
});

app.listen(PORT, '0.0.0.0', () => {
  const ip = getIP();
  console.log('==============================================');
  console.log(' TOTEM FOTOGRAFICO NAVEGADOR FINAL');
  console.log('==============================================');
  console.log('PC: http://localhost:' + PORT);
  console.log('Celular: http://' + ip + ':' + PORT);
  console.log('Galeria: http://' + ip + ':' + PORT + '/galeria');
  console.log('==============================================');
});
process.on('uncaughtException', (err) => {
  console.error('ERRO NÃO TRATADO:');
  console.error(err);
});

process.on('unhandledRejection', (err) => {
  console.error('PROMISE REJEITADA:');
  console.error(err);
});
