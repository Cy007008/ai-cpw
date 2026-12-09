const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');
const { createWorkBuddyCloud } = require('@tencent-ai/workbuddy-cloud-sdk');
// 云服务配置加载优先级：环境变量 > cloud-config.local.js > cloud-config.js（模板）
function loadCloudConfig() {
  let base = {};
  try { base = require('./cloud-config'); } catch (e) { /* 模板缺失时忽略 */ }

  let local = {};
  try { local = require('./cloud-config.local'); } catch (e) { /* 无本地配置时忽略 */ }

  return {
    endpoint: (process.env.CLOUD_ENDPOINT || local.endpoint || base.endpoint || '').trim(),
    publishableKey: (process.env.CLOUD_PUBLISHABLE_KEY || local.publishableKey || base.publishableKey || '').trim()
  };
}
const cloudConfig = loadCloudConfig();

// 免密钥云服务客户端（凭证可在设置中更换，无需重新打包）
let cloud = null;
let cloudIdentity = '';

function buildCloud(endpoint, publishableKey) {
  if (!endpoint || !publishableKey) return null;
  try {
    return createWorkBuddyCloud({ endpoint, publishableKey });
  } catch (e) {
    console.error('[云服务] 初始化失败：', e.message);
    return null;
  }
}
cloud = buildCloud(cloudConfig.endpoint, cloudConfig.publishableKey);
cloudIdentity = `${cloudConfig.endpoint || ''}|${cloudConfig.publishableKey || ''}`;

// 按当前设置返回云服务客户端；凭证变化时才重建实例
function getCloud() {
  const s = store.get('settings') || {};
  const endpoint = (s.cloudEndpoint || cloudConfig.endpoint || '').trim();
  const publishableKey = (s.cloudPublishableKey || cloudConfig.publishableKey || '').trim();
  const identity = `${endpoint}|${publishableKey}`;
  if (identity !== cloudIdentity) {
    cloud = buildCloud(endpoint, publishableKey);
    cloudIdentity = identity;
  }
  return cloud;
}

// 本地数据存储（配置文件位于用户目录）
const store = new Store({
  name: 'content-studio-data',
  defaults: {
    settings: {
      aiProvider: 'openai',
      aiApiKey: '',
      aiBaseUrl: 'https://api.openai.com/v1',
      aiModel: 'gpt-4o-mini',
      theme: 'light',
      author: ''
    },
    projects: [],
    contents: [],
    materials: [],
    aiConfigs: []
  }
});

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 680,
    title: '内容生产工作台',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      enableRemoteModule: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // 开发模式打开调试工具
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ==================== IPC 通信 ====================

// 读取全部数据
ipcMain.handle('store:get', (_event, key) => {
  return store.get(key);
});

// 写入数据
ipcMain.handle('store:set', (_event, key, value) => {
  store.set(key, value);
  return { success: true };
});

// 删除数据
ipcMain.handle('store:delete', (_event, key) => {
  store.delete(key);
  return { success: true };
});

// 获取配置文件路径
ipcMain.handle('store:path', () => {
  return store.path;
});

// 打开文件保存对话框
ipcMain.handle('dialog:save', async (_event, options) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: options.title || '保存文件',
    defaultPath: options.defaultPath || '',
    filters: options.filters || [{ name: '文本文件', extensions: ['txt'] }]
  });
  return result;
});

// 打开文件选择对话框
ipcMain.handle('dialog:open', async (_event, options) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: options.title || '选择文件',
    properties: options.properties || ['openFile'],
    filters: options.filters || []
  });
  return result;
});

// 写文件
ipcMain.handle('file:write', async (_event, filePath, content) => {
  try {
    fs.writeFileSync(filePath, content, 'utf-8');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 读文件
ipcMain.handle('file:read', async (_event, filePath) => {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return { success: true, content };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 在系统默认浏览器打开链接
ipcMain.handle('shell:openExternal', async (_event, url) => {
  await shell.openExternal(url);
  return { success: true };
});

// 自有 API Key 通道（用户自己的额度，随时可换）
async function callCustomAI(settings, payload) {
  const baseUrl = (settings.aiBaseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const apiKey = settings.aiApiKey || '';
  if (!apiKey) {
    return { success: false, error: '尚未填写 API Key，请在设置中填写', channel: 'custom' };
  }
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: settings.aiModel || 'deepseek-chat',
        messages: payload.messages,
        temperature: payload.temperature ?? 0.85,
        max_tokens: payload.maxTokens || 8000
      })
    });
    const data = await response.json();
    if (!response.ok) {
      return {
        success: false,
        error: data.error?.message || `请求失败 (${response.status})`,
        channel: 'custom'
      };
    }
    return {
      success: true,
      content: data.choices?.[0]?.message?.content || '',
      source: 'custom',
      model: settings.aiModel || 'deepseek-chat',
      channel: 'custom'
    };
  } catch (e) {
    return { success: false, error: e.message, channel: 'custom' };
  }
}

// 智能调用：按设置走「免密钥云服务」或「自有 API Key」
ipcMain.handle('ai:smart', async (_event, payload) => {
  const settings = store.get('settings') || {};
  const channel = settings.aiChannel || 'cloud';

  if (channel === 'custom') {
    return callCustomAI(settings, payload);
  }

  const client = getCloud();
  if (!client) {
    return {
      success: false,
      error: '云服务未配置',
      hint: '请在 src/cloud-config.local.js 填入你的 endpoint 与 publishableKey，或在「设置 → 高级 → 更换云服务凭证」中填写。',
      channel: 'cloud'
    };
  }

  let models = [];
  try {
    models = await client.llm.models.list();
  } catch (e) {
    return {
      success: false,
      error: `云服务不可用：${e.error?.code || e.message}`,
      channel: 'cloud'
    };
  }

  // 按指定模型调用；所选模型不可用时回退到 auto，再回退到任意可用模型
  const wanted = payload.model || settings.cloudModel || 'auto';
  let model = models.find(m => m.id === wanted && m.disabled !== true);
  if (!model && wanted !== 'auto') {
    model = models.find(m => m.id === 'auto' && m.disabled !== true);
  }
  if (!model) {
    model = models.find(m => m.disabled !== true && m.id !== 'auto') ||
            models.find(m => m.disabled !== true);
  }
  if (!model) {
    return { success: false, error: '云服务暂无可用模型', channel: 'cloud' };
  }

  try {
    let answer = '';
    for await (const chunk of client.llm.chat.completions.create({
      model: model.id,
      messages: payload.messages,
      stream: true,
      temperature: payload.temperature ?? 0.85
    })) {
      const delta = chunk.choices[0]?.delta;
      if (delta?.content) answer += delta.content;
    }
    return {
      success: true,
      content: answer,
      source: 'cloud',
      model: model.id,
      channel: 'cloud'
    };
  } catch (e) {
    const code = e.error?.code || e.code || '';
    let hint = '';
    if (code.startsWith('quota_')) {
      hint = '云服务额度不足。可在「设置 → 更换云服务账号」填入另一个有额度账号的凭证，或切换到「自有 API Key」通道。';
    } else if (code.startsWith('auth_')) {
      hint = '云服务凭证无效，请检查设置里的 Endpoint 与 Publishable Key。';
    } else if (code.startsWith('gateway_') || code.startsWith('model_')) {
      hint = '模型服务暂时不可用，可稍后重试或换一个模型。';
    }
    return {
      success: false,
      error: e.error?.message || e.message,
      code,
      hint,
      requestId: e.requestId,
      channel: 'cloud'
    };
  }
});

// ==================== 封面图生成 ====================

// 各平台封面规格：宽高比 + 生成尺寸 + 合成画布尺寸
const COVER_SPECS = {
  douyin:      { ratio: '9:16', gen: '1024x1536', w: 1080, h: 1920, label: '抖音竖版 9:16' },
  xiaohongshu: { ratio: '3:4',  gen: '1024x1536', w: 1080, h: 1440, label: '小红书 3:4' },
  shipinhao:   { ratio: '9:16', gen: '1024x1536', w: 1080, h: 1920, label: '视频号竖版 9:16' },
  bilibili:    { ratio: '16:9', gen: '1536x1024', w: 1920, h: 1080, label: 'B站横版 16:9' },
  wechat:      { ratio: '2.35:1', gen: '1536x1024', w: 1200, h: 510, label: '公众号首图' }
};

// 封面风格预设：把风格描述拼进提示词，避免用户自己想
const COVER_STYLES = {
  clean:   { name: '简约留白', prompt: '柔和的米白或浅灰渐变背景，画面边缘有精致的植物叶片、柔和的几何形状或淡雅的水彩晕染作为装饰，中央区域保持相对简洁但背景本身有细腻的纹理和层次' },
  bold:    { name: '大字冲击', prompt: '高对比度的撞色背景，大胆的几何色块、粗线条、放射状图形或重叠的圆形，视觉冲击力强，色彩饱和鲜明，画面有明确的图形结构' },
  warm:    { name: '温暖生活', prompt: '温暖的生活化场景，阳光透过窗户的光斑、咖啡杯、书本、绿植等日常物品，暖色调，浅景深虚化，真实摄影质感' },
  tech:    { name: '科技感', prompt: '深蓝紫色调的科技背景，抽象的光线轨迹、流动的曲线、粒子光效、矩阵网格或电路板纹理，未来感，有明确的视觉焦点' },
  fresh:   { name: '清新自然', prompt: '清新的自然场景，绿叶植物、花朵、水珠、柔和的阳光，淡绿色和浅色调，明亮通透，有具体的植物和光影细节' },
  dark:    { name: '暗调高级', prompt: '深色高级质感背景，如深色大理石纹理、暗色织物、金属光泽或夜晚的城市光斑，局部有柔和的暖光点缀，层次丰富' }
};

// 解析图片生成配置（与渲染层 resolveCoverConfig 逻辑保持一致）
function resolveCoverConfig(s) {
  const mode = s.coverMode || 'follow';

  if (mode === 'none') {
    return { ok: false, mode: 'none', reason: '未启用 AI 生图' };
  }

  if (mode === 'follow') {
    const channel = s.aiChannel || 'cloud';
    if (channel !== 'custom') {
      return {
        ok: false, mode: 'follow',
        reason: '当前内容是「免密钥云服务」，该服务不提供图片生成。请切换到自有 API Key，或在设置里单独配置图片 API。'
      };
    }
    const baseUrl = (s.aiBaseUrl || '').replace(/\/+$/, '');
    const apiKey = s.aiApiKey || '';
    if (!baseUrl || !apiKey) {
      return { ok: false, mode: 'follow', reason: '自有 API Key 尚未填写完整' };
    }
    return { ok: true, mode: 'follow', baseUrl, apiKey, model: s.aiImageModel || 'gpt-image-1' };
  }

  const baseUrl = (s.coverBaseUrl || '').replace(/\/+$/, '');
  const apiKey = s.coverApiKey || '';
  if (!baseUrl || !apiKey) {
    return { ok: false, mode: 'custom', reason: '尚未填写图片 API 的 Base URL 或 Key' };
  }
  return { ok: true, mode: 'custom', baseUrl, apiKey, model: s.coverModel || 'agnes-image-2.5-flash' };
}

// 调用图像生成接口
ipcMain.handle('cover:generate', async (_event, payload) => {
  const s = store.get('settings') || {};
  const conf = resolveCoverConfig(s);
  if (!conf.ok) {
    return { success: false, error: conf.reason, needConfig: true, mode: conf.mode };
  }
  const baseUrl = conf.baseUrl;
  const apiKey = conf.apiKey;

  const spec = COVER_SPECS[payload.platform] || COVER_SPECS.xiaohongshu;
  const style = COVER_STYLES[payload.style] || COVER_STYLES.clean;
  const subject = (payload.subject || '').trim();

  // 提示词：以「要画什么」为主，而非「不要什么」
  // 之前因连续强调「纯色/留白/无元素/禁止文字」导致模型输出纯色图 —— 这里改成正向描述
  const subjectLine = subject
    ? '这张图的主题与' + subject + '相关，画面中要有能体现这个主题的具体视觉元素、物品或场景。'
    : '';
  const prompt = [
    subjectLine,
    '画面风格：' + style.prompt + '。',
    '构图：视觉元素主要分布在画面四周和下半部分，中心上方留出一块相对平整的区域用于后期叠加标题文字。',
    '色彩：层次丰富，有明显的明暗对比和色彩变化，不要单一纯色。',
    '画质：高清细节，专业商业摄影或数字艺术质感。',
    '重要：画面中不要出现任何文字、字母或水印。'
  ].filter(Boolean).join('\n');

  try {
    const response = await fetch(baseUrl + '/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body: JSON.stringify({
        model: conf.model,
        prompt: prompt,
        n: 1,
        size: spec.gen
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return { success: false, error: (data.error && data.error.message) || ('请求失败 (' + response.status + ')') };
    }
    const item = data.data && data.data[0];
    if (!item) return { success: false, error: '接口未返回图片' };

    // 优先用 b64，其次下载 url 转 base64（渲染进程不能直接跨域取图）
    let b64 = item.b64_json || '';
    if (!b64 && item.url) {
      const imgRes = await fetch(item.url);
      const buf = Buffer.from(await imgRes.arrayBuffer());
      b64 = buf.toString('base64');
    }
    if (!b64) return { success: false, error: '无法获取图片数据' };

    return {
      success: true,
      image: 'data:image/png;base64,' + b64,
      prompt: prompt,
      spec: spec
    };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// 保存封面到磁盘
ipcMain.handle('cover:save', async (_event, payload) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存封面图',
    defaultPath: payload.defaultName || 'cover.png',
    filters: [{ name: 'PNG 图片', extensions: ['png'] }]
  });
  if (result.canceled || !result.filePath) return { success: false, canceled: true };

  try {
    const base64 = String(payload.dataUrl || '').replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(result.filePath, Buffer.from(base64, 'base64'));
    return { success: true, path: result.filePath };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// 返回封面规格与风格（供渲染进程展示）
ipcMain.handle('cover:options', () => ({
  specs: COVER_SPECS,
  styles: COVER_STYLES
}));

// 查询可用模型（供设置面板展示）
ipcMain.handle('ai:models', async () => {
  const client = getCloud();
  if (!client) return { success: false, error: '云服务未配置' };
  try {
    const models = await client.llm.models.list();
    return {
      success: true,
      models: models.map(m => ({
        id: m.id,
        name: m.name || m.id,
        disabled: m.disabled === true,
        description: m.descriptionZh || m.description || '',
        credits: m.credits || ''
      }))
    };
  } catch (e) {
    return { success: false, error: e.error?.code || e.message };
  }
});

// 当前生效的云服务凭证（供设置面板回填）
ipcMain.handle('cloud:config', () => {
  const s = store.get('settings') || {};
  return {
    endpoint: s.cloudEndpoint || cloudConfig.endpoint,
    publishableKey: s.cloudPublishableKey || cloudConfig.publishableKey
  };
});
