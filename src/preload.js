const { contextBridge, ipcRenderer } = require('electron');

// 安全暴露给渲染进程的 API
contextBridge.exposeInMainWorld('electronAPI', {
  // 数据存储
  store: {
    get: (key) => ipcRenderer.invoke('store:get', key),
    set: (key, value) => ipcRenderer.invoke('store:set', key, value),
    delete: (key) => ipcRenderer.invoke('store:delete', key),
    path: () => ipcRenderer.invoke('store:path')
  },

  // 文件操作
  dialog: {
    save: (options) => ipcRenderer.invoke('dialog:save', options),
    open: (options) => ipcRenderer.invoke('dialog:open', options)
  },
  file: {
    write: (path, content) => ipcRenderer.invoke('file:write', path, content),
    read: (path) => ipcRenderer.invoke('file:read', path)
  },

  // 外部链接
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),

  // AI 请求
  ai: {
    smart: (payload) => ipcRenderer.invoke('ai:smart', payload),
    models: () => ipcRenderer.invoke('ai:models')
  },

  // 云服务凭证（可在设置中更换）
  cloudConfig: () => ipcRenderer.invoke('cloud:config'),

  // 封面图生成
  cover: {
    generate: (payload) => ipcRenderer.invoke('cover:generate', payload),
    save: (payload) => ipcRenderer.invoke('cover:save', payload),
    options: () => ipcRenderer.invoke('cover:options')
  }
});
