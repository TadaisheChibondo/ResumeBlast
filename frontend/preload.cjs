// frontend/preload.cjs
const { contextBridge, ipcRenderer } = require("electron");

// This safely exposes exactly ONE function to your React frontend
contextBridge.exposeInMainWorld("electronAPI", {
  getDeviceId: () => ipcRenderer.invoke("get-device-id"),
});
