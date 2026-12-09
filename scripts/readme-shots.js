// README 截图生成器：生成用于文档展示的界面与封面样例
// 用法：powershell -NoProfile -ExecutionPolicy Bypass -File scripts/readme-shots.ps1
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
app.disableHardwareAcceleration();

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'screenshots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const mem = {};
ipcMain.handle('store:get', (e, k) => mem[k]);
ipcMain.handle('store:set', () => ({ success: true }));
ipcMain.handle('store:delete', () => ({ success: true }));
ipcMain.handle('store:path', () => '(memory)');
ipcMain.handle('cloud:config', () => ({ endpoint: '', publishableKey: '' }));
ipcMain.handle('ai:models', () => ({ success: false }));
ipcMain.handle('cover:options', () => ({ specs: {}, styles: {} }));
ipcMain.handle('ai:smart', () => ({ success: false, error: 'demo' }));
ipcMain.handle('cover:generate', () => ({ success: false, error: 'demo' }));

setTimeout(() => { console.log('TIMEOUT'); app.exit(2); }, 120000);

// 演示数据：五平台各若干条，覆盖三种状态与风险项
const SEED = `(function(){
  var d0 = todayStr();
  var d1 = shiftDate(d0, 1);
  var d2 = shiftDate(d0, 2);
  allContent.length = 0;
  allContent.push({ id:'c1', platform:'douyin', date:d0, type:'full', status:'ready', title:'AI 10秒搞定周报',
    data:{ hook:'还在熬夜写周报？其实AI 10秒就能搞定。',
           script:'【0-3秒·钩子】你还在熬夜写周报？其实 AI 10 秒就能搞定。\\n【3-20秒·卖点1】把零散想法丢给 AI，自动理成有条理的文档。\\n【20-40秒·卖点2】会议录音转文字，重点自动提炼。\\n【40-60秒·结尾】工具放评论区了，先点赞收藏。',
           bgm:'快节奏卡点音乐', cover:'AI 10秒搞定周报', cta:'先点赞，评论区扣「想要」', tags:'#AI工具 #办公提效 #打工人' },
    createdAt:'09:12', updatedAt:'09:12' });
  allContent.push({ id:'c2', platform:'douyin', date:d0, type:'script', status:'draft', title:'全网最好的效率工具盘点',
    data:{ hook:'全网最好的效率工具盘点', script:'稳赚不赔的副业选择，零风险起步。',
           bgm:'轻快电子', cover:'效率工具盘点', cta:'评论区告诉我', tags:'#副业 #效率' },
    createdAt:'10:30', updatedAt:'10:30' });
  allContent.push({ id:'c3', platform:'xiaohongshu', date:d0, type:'note', status:'published', title:'谁懂啊！AI让我准点下班了',
    data:{ title20:'谁懂啊！AI让我准点下班了',
           body:'✨以前我最怕周一，一堆周报会议纪要等着写。\\n💡直到把这几个 AI 用法摸透，现在每天 6 点准时走人：\\n📝【写周报】随手记几句丢给 AI，结构化周报就出来了。\\n🎙【会议纪要】录音转文字 + 自动提炼重点。\\n⭐️先收藏！哪天加班崩溃时翻出来看看～',
           cover:'3:4 干净背景 + 大字标题', save:'结尾引导收藏关注', tags:'#职场效率 #AI工具 #打工人必备' },
    createdAt:'11:00', updatedAt:'11:00' });
  allContent.push({ id:'c4', platform:'wechat', date:d1, type:'full', status:'draft', title:'我用AI把每天的工作时间缩短了2小时',
    data:{ title:'我用AI把每天的工作时间缩短了2小时',
           story:'上周五晚上 9 点，我同事还在改第 8 版周报。那一刻我意识到，我们不是不够努力，而是把太多时间花在了本可自动完成的事上。',
           body:'【一、被重复工作吃掉的时间】职场人平均每天 40% 时间花在重复文档上。\\n金句：忙碌不等于高效。\\n【二、AI 不是替代你】把周报、纪要、表格交给 AI，把时间花在需要思考的事上。\\n【三、从会用到用好】专有名词要核对，数据范围要限定，把 AI 当成需要把关的助手。',
           action:'①挑一件最烦的重复工作 ②用 AI 做一遍 ③对比省下的时间', cta:'点个「在看」，让更多人准时下班' },
    createdAt:'14:20', updatedAt:'14:20' });
  allContent.push({ id:'c5', platform:'bilibili', date:d1, type:'full', status:'ready', title:'AI 真能提效？我实测了 3 个办公场景',
    data:{ title:'AI 真能提效？我实测了 3 个办公场景，结果出乎意料',
           intro:'如果你每天都在为写周报、整纪要、做表格发愁，这条视频可能会改变你的工作方式。',
           storyboard:'【00:30 场景一·写周报】屏幕录制，输入零散记录，AI 整理成结构化周报，省 20 分钟。\\n【02:00 场景二·会议纪要】录音转文字+重点高亮，注意核对专有名词。\\n【04:00 场景三·数据表格】自然语言生成 Excel 公式，限定范围准确率更高。',
           chapters:'00:00 开场 / 00:30 写周报 / 02:00 会议纪要 / 04:00 数据表格', cover:'16:9 另做带标题字版本', cta:'一键三连' },
    createdAt:'15:00', updatedAt:'15:00' });
  allContent.push({ id:'c6', platform:'shipinhao', date:d2, type:'full', status:'draft', title:'拉开差距的不是努力',
    data:{ hook:'你有没有发现，越努力加班的人，越容易被工作淹没？',
           script:'真正拉开差距的，不是谁更能熬，而是谁更会用工具。把重复的工作交给 AI，写周报、整纪要、做表格，几分钟搞定。省下来的时间，用来学习、用来思考。',
           quote:'拉开差距的不是努力，是会用一个好工具', cta:'发给那个总在加班的朋友', tags:'#AI提效 #职场干货' },
    createdAt:'16:40', updatedAt:'16:40' });
  allMaterials.length = 0;
  allMaterials.push({ id:'m1', kind:'source', title:'AI 办公提效课 · 主素材',
    content:'教职场人用 AI 处理日常工作。适合不想加班的办公族、想提升效率的职场新人。三个卖点：① 写周报、会议纪要 10 秒搞定；② 不会 Excel 函数也能用自然语言做表格；③ 不用学复杂提示词，照着模板复制就能用。真实案例：有学员原来每天加班 2 小时写文档，学完后准点下班。',
    createdAt:'09:00', updatedAt:'09:00' });
  allMaterials.push({ id:'m2', kind:'selling', title:'三大核心卖点',
    content:'1. 10 秒出稿，不用等\\n2. 不用学提示词，复制就能用\\n3. 有真实案例背书，不是空谈',
    createdAt:'09:05', updatedAt:'09:05' });
  allMaterials.push({ id:'m3', kind:'quote', title:'金句合集',
    content:'忙碌不等于高效。\\n拉开差距的不是努力，是会用一个好工具。',
    createdAt:'09:08', updatedAt:'09:08' });
  allMaterials.push({ id:'m4', kind:'title', title:'爆款标题参考',
    content:'谁懂啊！AI 让我准点下班了 😭\\n我用 AI 把工作时间缩短了 2 小时\\n这 3 个 AI 用法，救了我的周一',
    createdAt:'09:10', updatedAt:'09:10' });
  allTemplates.length = 0; loadTemplates();
  currentPlatform = 'douyin'; selectedDate = d0; renderDay();
})()`;

// 9 版式封面拼图数据
const COVERS = [
  { p:'impactRed',    l:'impact',   t:'AI提效|准点下班',              s:'打工人必看的3个方法', b:'干货' },
  { p:'impactBlue',   l:'bars',     t:'写周报,整纪要,做表格',         s:'这3件事AI都能帮你', b:'' },
  { p:'impactYellow', l:'number',   t:'3个方法让你准点下班',          s:'亲测有效', b:'3招' },
  { p:'indigo',       l:'card',     t:'我用AI把工时缩短2小时',         s:'方法都在这里', b:'TIPS' },
  { p:'navy',         l:'frame',    t:'实测5款AI写作工具',             s:'哪个最值得买', b:'测评' },
  { p:'cream',        l:'magazine', t:'内容创作者的2026',              s:'这些趋势要提前布局', b:'FEATURE' },
  { p:'candy',        l:'sticky',   t:'谁懂啊！终于准点下班了',        s:'这3个工具真的救命', b:'' },
  { p:'mint',         l:'bubble',   t:'别再手动整理会议纪要了',        s:'一键搞定', b:'必看' },
  { p:'sage',         l:'minimal',  t:'慢下来|把时间花在思考上',       s:'效率方法论', b:'' },
];

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1440, height: 900, show: true,
    webPreferences: { preload: path.join(ROOT, 'src', 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.webContents.on('render-process-gone', (e, d) => console.log('GONE', JSON.stringify(d)));

  await win.loadFile(path.join(ROOT, 'src', 'index.html'));
  await new Promise(r => setTimeout(r, 1200));
  await win.webContents.executeJavaScript(SEED);
  await new Promise(r => setTimeout(r, 500));

  async function shot(name) {
    await new Promise(r => setTimeout(r, 900));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('SHOT', name);
  }

  // 1. 主界面
  await shot('01-main');

  // 2. 一键生成弹窗
  await win.webContents.executeJavaScript('openGenerate();');
  await new Promise(r => setTimeout(r, 400));
  await win.webContents.executeJavaScript('var t=document.getElementById("toggleAdvanced"); if(t) t.click();');
  await new Promise(r => setTimeout(r, 300));
  await win.webContents.executeJavaScript('applyTemplate("tpl_builtin_office");');
  await shot('02-generate');

  // 3. 发布日历
  await win.webContents.executeJavaScript('closeGenerate(); switchPage("calendar");');
  await shot('03-calendar');

  // 4. 发布前检查
  await win.webContents.executeJavaScript('switchPage("risk");');
  await shot('04-risk');

  // 5. 素材库
  await win.webContents.executeJavaScript('switchPage("materials");');
  await shot('05-materials');

  // 6. 封面设计引擎拼图（3x3）
  await win.webContents.executeJavaScript('switchPage("history");');
  const gridData = await win.webContents.executeJavaScript(`(function(){
    var covers = ${JSON.stringify(COVERS)};
    var W = 360, H = 480, GAP = 18, PAD = 28, LABEL = 34;
    var COLS = 3, ROWS = 3;
    var totalW = PAD*2 + W*COLS + GAP*(COLS-1);
    var totalH = PAD*2 + (H+LABEL)*ROWS + GAP*(ROWS-1);
    var big = document.createElement('canvas');
    big.width = totalW; big.height = totalH;
    var bx = big.getContext('2d');
    bx.fillStyle = '#0f172a'; bx.fillRect(0,0,totalW,totalH);
    var src = document.getElementById('coverCanvas');
    var old = { platform: coverState.platform, palette: coverState.palette, layout: coverState.layout,
                title: coverState.title, subtitle: coverState.subtitle, badge: coverState.badgeText,
                texture: coverState.texture, bg: coverState.bgImage };
    covers.forEach(function(c, i){
      coverState.platform = 'xiaohongshu';
      coverState.bgImage = null;
      coverState.palette = c.p;
      coverState.layout = c.l;
      coverState.texture = 'dots';
      coverState.title = c.t;
      coverState.subtitle = c.s;
      coverState.badgeText = c.b;
      coverState.titleSize = 1;
      coverState.textColor = 'auto';
      composeCoverCode();
      var col = i % COLS, row = Math.floor(i / COLS);
      var x = PAD + col*(W+GAP);
      var y = PAD + row*(H+LABEL+GAP);
      bx.drawImage(src, x, y, W, H);
      bx.fillStyle = '#94a3b8';
      bx.font = '600 15px sans-serif';
      bx.textAlign = 'left';
      bx.fillText(c.l.toUpperCase(), x, y + H + 22);
    });
    coverState.platform = old.platform; coverState.palette = old.palette; coverState.layout = old.layout;
    coverState.title = old.title; coverState.subtitle = old.subtitle; coverState.badgeText = old.badge;
    coverState.texture = old.texture; coverState.bgImage = old.bg;
    return big.toDataURL('image/png');
  })()`);
  fs.writeFileSync(path.join(OUT, '06-cover-layouts.png'), Buffer.from(gridData.replace(/^data:image\/png;base64,/, ''), 'base64'));
  console.log('SHOT 06-cover-layouts');

  console.log('DONE');
  app.exit(0);
}).catch(e => { console.log('ERR', e.message); app.exit(1); });