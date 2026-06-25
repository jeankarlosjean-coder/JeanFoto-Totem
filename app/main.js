const { app, BrowserWindow, session } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const http = require('http');

let server;
let win;

function criarJanela() {
  win = new BrowserWindow({
    fullscreen: true,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true
    }
  });

  win.loadURL('http://localhost:3001');
}

function verificarServidor() {
  return new Promise((resolve) => {
    const req = http.get('http://localhost:3001', (res) => {
      resolve(res.statusCode < 500);
    });

    req.on('error', () => {
      resolve(false);
    });

    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function esperarServidor() {
  for (let i = 0; i < 30; i++) {
    const ok = await verificarServidor();

    if (ok) {
      criarJanela();
      return;
    }

    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.error('Servidor não iniciou na porta 3001');
  app.quit();
}

app.whenReady().then(() => {
  server = fork(path.join(__dirname, 'server.js'));
  esperarServidor();
});

app.on('window-all-closed', () => {
  if (server) {
    server.kill();
  }

  app.quit();
});