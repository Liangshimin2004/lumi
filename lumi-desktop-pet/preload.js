const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('lumi', {
  // 窗口控制
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse-events', ignore),
  dragWindow: (dx, dy) => ipcRenderer.send('drag-window', dx, dy),
  moveWindowTo: (x, y) => ipcRenderer.send('move-window-to', x, y),
  moveWindowBy: (dx, dy) => ipcRenderer.send('move-window-by', dx, dy),
  getScreen: () => ipcRenderer.invoke('get-screen'),
  getWinPos: () => ipcRenderer.invoke('get-window-pos'),
  setWindowSize: (width, height) => ipcRenderer.invoke('win:set-size', { width, height }),
  onCursor: (cb) => ipcRenderer.on('cursor', (e, p) => cb(p)),
  appQuit: () => ipcRenderer.send('app-quit'),
  // 数据持久化（好感度等）
  getStore: () => ipcRenderer.invoke('store:get'),
  setStore: (data) => ipcRenderer.invoke('store:set', data),
  // AI 配置
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (cfg) => ipcRenderer.invoke('config:set', cfg),
  // AI 对话
  chat: (messages, opts) => ipcRenderer.invoke('ai:chat', messages, opts),
  // 文件翻译
  translateFile: (payload) => ipcRenderer.invoke('file:translate', payload),
  onTranslateProgress: (cb) => ipcRenderer.on('translate:progress', (e, msg) => cb(msg)),
  // 生成文档
  generateDoc: (payload) => ipcRenderer.invoke('doc:generate', payload),
  onDocProgress: (cb) => ipcRenderer.on('doc:progress', (e, msg) => cb(msg)),
  // 画画
  drawImage: (prompt) => ipcRenderer.invoke('ai:draw', prompt),
  saveImage: (payload) => ipcRenderer.invoke('save-image', payload),
  // 长期记忆
  getMemory: () => ipcRenderer.invoke('memory:get'),
  setMemory: (m) => ipcRenderer.invoke('memory:set', m),
  clearMemory: () => ipcRenderer.invoke('memory:clear'),
  extractMemory: (history) => ipcRenderer.invoke('memory:extract', history),
  // 系统操作
  openPath: (p) => ipcRenderer.invoke('shell:open-path', p),
  showItemInFolder: (p) => ipcRenderer.invoke('shell:show-item', p),
  copyText: (t) => ipcRenderer.invoke('clipboard:write-text', t)
})
