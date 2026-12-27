/// <reference types="vite/client" />

interface PromptCraftDesktopBridge {
  isElectron: boolean
  platform: string
  setTitleBarTheme: (mode: 'dark' | 'light') => void
}

interface Window {
  promptcraftDesktop?: PromptCraftDesktopBridge
}
