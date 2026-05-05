const path = require("node:path");
const { spawn } = require("node:child_process");
const { app, BrowserWindow } = require("electron");

const APP_PORT = Number(process.env.PORT || 3000);
const APP_URL = `http://127.0.0.1:${APP_PORT}`;
let backendProcess = null;

async function waitForServer(maxWaitMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    try {
      const res = await fetch(`${APP_URL}/api/health`);
      if (res.ok) return true;
    } catch (_error) {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 350));
  }
  return false;
}

function startBackend() {
  backendProcess = spawn(process.execPath, [path.join(__dirname, "..", "src", "server.js")], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(APP_PORT),
      LISTEN_HOST: "127.0.0.1",
    },
    stdio: "inherit",
  });

  backendProcess.on("exit", (code) => {
    if (code !== 0) {
      console.error(`[desktop] backend exited with code ${code}`);
    }
  });
}

function stopBackend() {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill();
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 980,
    minHeight: 700,
    title: "月底不慌",
    icon: path.join(__dirname, "..", "public", "icons", "icon-512.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  win.loadURL(APP_URL);
}

app.whenReady().then(async () => {
  startBackend();
  const ok = await waitForServer();
  if (!ok) {
    console.error("[desktop] backend failed to start in time");
    app.quit();
    return;
  }

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  stopBackend();
});
