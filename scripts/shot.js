// UI 截图工具：启动 Electron 抓取各页面截图，用于人工核对视觉效果
// 用法：powershell -NoProfile -Command "Set-Location '<项目目录>'; node scripts/shot.ps1"
// 注意：必须用 PowerShell 启动，MSYS bash 下 Electron GUI 进程会异常退出
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
app.disableHardwareAcceleration();

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

// 内存桩：不读写用户真实数据
const mem = {};
ipcMain.handle('store:get', (e, k) => mem[k]);
ipcMain.handle('store:set', () => ({ success: true }));
ipcMain.handle('store:delete', () => ({ success: true }));
ipcMain.handle('store:path', () => '(memory)');
ipcMain.handle('cloud:config', () => ({ endpoint: '', publishableKey: '' }));
ipcMain.handle('ai:models', () => ({ success: false }));
ipcMain.handle('cover:options', () => ({ specs: {}, styles: {} }));

setTimeout(() => { console.log('TIMEOUT'); app.exit(2); }, 90000);

const SEED = `(function(){
  allContent.length = 0;
  allContent.push({ id:'d1', platform:'douyin', date: todayStr(), type:'full', status:'ready', title:'AI 10秒搞定周报', data:{hook:'还在熬夜写周报？',script:'【0-3秒】你还在熬夜写周报？其实AI 10秒就能搞定。',tags:'#AI工具 #办公提效'}, createdAt:'09:12', updatedAt:'09:12' });
  allContent.push({ id:'d2', platform:'douyin', date: todayStr(), type:'script', status:'draft', title:'全网最好的AI工具', data:{hook:'全网最好的AI工具',script:'稳赚不赔的副业',tags:'#副业'}, createdAt:'10:30', updatedAt:'10:30' });
  allContent.push({ id:'x1', platform:'xiaohongshu', date: todayStr(), type:'note', status:'published', title:'谁懂啊！AI让我准点下班', data:{title20:'谁懂啊！AI让我准点下班',body:'✨以前最怕周一，一堆周报等着写。',tags:'#职场效率'}, createdAt:'11:00', updatedAt:'11:00' });
  allMaterials.push({ id:'m1', kind:'source', title:'AI 办公课主素材', content:'教职场人用 AI 处理日常工作，三个卖点：写周报、会议纪要、做表格。', updatedAt:'10:00' });
  renderDay();
})()`;

app.whenReady().then(async () => {
  // 必须 show:true —— 隐藏窗口的 capturePage 会返回合成器缓存帧，截到旧画面
  const win = new BrowserWindow({
    width: 1400, height: 900, show: true,
    webPreferences: { preload: path.join(ROOT, 'src', 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.webContents.on('render-process-gone', (e, d) => console.log('RENDER_GONE', JSON.stringify(d)));

  await win.loadFile(path.join(ROOT, 'src', 'index.html'));
  await new Promise(r => setTimeout(r, 900));
  await win.webContents.executeJavaScript(SEED);
  await new Promise(r => setTimeout(r, 400));

  // 等待两帧渲染 + 额外延时，避免截到旧帧
  async function shot(name) {
    await new Promise(r => setTimeout(r, 900));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('SHOT', name);
  }

  await shot('01-day');

  for (const p of ['calendar', 'risk', 'history', 'materials']) {
    await win.webContents.executeJavaScript('switchPage("' + p + '")');
    const active = await win.webContents.executeJavaScript(
      "Array.from(document.querySelectorAll('.nav-item.active')).map(function(b){return b.dataset.page||b.dataset.platform||b.id}).join(',')"
    );
    console.log('NAV', p, '->', active);
    await shot('02-' + p);
    // 截图后再次确认，若与截图不符说明抓到了旧帧
    const after = await win.webContents.executeJavaScript(
      "Array.from(document.querySelectorAll('.nav-item.active')).map(function(b){return b.dataset.page||b.dataset.platform||b.id}).join(',')"
    );
    if (after !== active) console.log('WARN stale frame for', p, '->', after);
  }

  await win.webContents.executeJavaScript('switchPlatform("douyin"); openGenerate();');
  await shot('03-generate');

  await win.webContents.executeJavaScript('document.getElementById("toggleAdvanced").click(); applyTemplate("tpl_builtin_office");');
  await shot('04-generate-advanced');

  await win.webContents.executeJavaScript('closeGenerate(); openCoverPanel(allContent.find(c=>c.id==="d1"));');
  await shot('05-cover');

  console.log('DONE');
  app.exit(0);
}).catch(e => { console.log('ERR', e.message); app.exit(1); });