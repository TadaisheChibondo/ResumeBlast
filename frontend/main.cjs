const { app, BrowserWindow, Menu, ipcMain } = require("electron");
const path = require("path");
const { execFile } = require("child_process");
const { machineIdSync } = require("node-machine-id"); // <-- NEW

let mainWindow;
let backendProcess;

function startBackend() {
  const isPackaged = app.isPackaged;

  let backendPath;
  if (!isPackaged) {
    // Look in the new resources folder during development
    backendPath = path.join(__dirname, "resources", "run_server.exe");
  } else {
    // When packaged, Electron puts extra files in process.resourcesPath
    backendPath = path.join(process.resourcesPath, "run_server.exe");
  }

  console.log(`Launching background engine at: ${backendPath}`);

  backendProcess = execFile(backendPath, (err, stdout, stderr) => {
    if (err) {
      console.error("Failed to start backend engine:", err);
      return;
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 760,
    height: 850,
    title: "Resume Blast", // This sets the title for the taskbar
    autoHideMenuBar: true, // <-- NEW: Hides the File/Edit/View menu
    icon: path.join(__dirname, "public/favicon.ico"),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.cjs"), // <-- NEW: Attaches the bridge
    },
    titleBarStyle: "default",
  });

  // <-- NEW: Completely removes the default Electron application menu
  Menu.setApplicationMenu(null);

  if (!app.isPackaged) {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "dist/index.html"));
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// --- NEW: Hardware ID Listener ---
ipcMain.handle("get-device-id", () => {
  try {
    // Grabs the original hardware ID and takes the first 8 characters
    const fullId = machineIdSync({ original: true });
    return `NUST-${fullId.substring(0, 8).toUpperCase()}`;
  } catch (error) {
    console.error("Failed to get machine ID", error);
    return "NUST-UNKNOWN";
  }
});

// 1. When Electron is ready, launch backend and open window
app.whenReady().then(() => {
  // Comment out startBackend() during testing if you are still running python manually
  startBackend();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// 2. Crucial: Clean up and kill the backend process when user closes the app
app.on("window-all-closed", () => {
  if (backendProcess) {
    console.log("Terminating background engine...");
    backendProcess.kill();
  }
  if (process.platform !== "darwin") app.quit();
});
