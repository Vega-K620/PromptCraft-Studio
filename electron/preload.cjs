'use strict'

const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('promptcraftDesktop', {
  isElectron: true,
  platform: process.platform,
  setTitleBarTheme(mode) {
    ipcRenderer.send(
      'promptcraft:set-titlebar-theme',
      mode === 'light' ? 'light' : 'dark',
    )
  },
})
