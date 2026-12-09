// ========== 全局状态 ==========
let currentPlatform = 'douyin';
let selectedDate = '';
let settings = {};
let allContent = [];
let allMaterials = [];
let editingId = null;
let currentView = 'platform';
let historyFilter = { q: '', platform: 'all', status: 'all', date: '' };

// ========== 工具函数 ==========
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function formatDate(s) {
  if (!s) return '';
  const parts = s.split('-');
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}
function weekdayOf(s) {
  return ['周日','周一','周二','周三','周四','周五','周六'][new Date(s + 'T00:00:00').getDay()];
}
function shiftDate(s, offset) {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, s => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[s]);
}
function nowTime() {
  return new Date().toLocaleString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}
function titleOf(item) {
  const cfg = PLATFORMS[item.platform];
  if (!cfg) return item.title || '未命名内容';
  for (const f of cfg.fields) {
    const v = item.data?.[f.key];
    if (v && String(v).trim()) return String(v).trim().split('\n')[0].slice(0, 60);
  }
  return item.title || '未命名内容';
}

// ========== 持久化（防抖，避免高频全量写盘） ==========
let saveTimer = null;
let savePending = null;
function scheduleSave(key, value) {
  savePending = savePending || {};
  savePending[key] = value;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
}
async function flushSave() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (!savePending) return;
  const batch = savePending;
  savePending = null;
  for (const key of Object.keys(batch)) {
    await window.electronAPI.store.set(key, batch[key]);
  }
}
function saveContents() { scheduleSave('contents', allContent); }
function saveMaterials() { scheduleSave('materials', allMaterials); }
window.addEventListener('beforeunload', () => { if (saveTimer) flushSave(); });

// ========== 初始化 ==========
async function init() {
  // 读取失败时降级为空数据，避免整个界面初始化中断
  const safeGet = async (key, fallback) => {
    try { return (await window.electronAPI.store.get(key)) ?? fallback; }
    catch (e) { console.warn('读取 ' + key + ' 失败：', e.message); return fallback; }
  };
  settings = await safeGet('settings', {});
  allContent = await safeGet('contents', []);
  allMaterials = await safeGet('materials', []);
  const savedTemplates = await safeGet('templates', []);
  loadTemplates();
  // 自定义模板追加到内置之后
  savedTemplates.forEach(t => { if (!allTemplates.some(x => x.id === t.id)) allTemplates.push(t); });
  selectedDate = todayStr();

  allContent.forEach(c => {
    if (!c.status) c.status = 'draft';
    if (!c.updatedAt) c.updatedAt = c.createdAt || '';
  });

  updateAIStatus();
  await fillSettingsForm();

  document.getElementById('datePicker').value = selectedDate;
  bindDateEvents();
  bindNav();
  bindModals();
  bindGenerate();
  bindHistory();
  bindMaterials();
  bindCalendar();
  bindRiskPanel();
  bindTemplates();
  bindCoverPanel();

  renderDay();
}

// ========== 导航 ==========
function bindNav() {
  document.querySelectorAll('.nav-item[data-platform]').forEach(btn => {
    btn.addEventListener('click', () => switchPlatform(btn.dataset.platform));
  });
  document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
    btn.addEventListener('click', () => switchPage(btn.dataset.page));
  });
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
}

function setActiveNav(selector) {
  // 只清平台区和工作台区的项，不碰设置按钮
  document.querySelectorAll('.nav-item[data-platform], .nav-item[data-page]').forEach(b => b.classList.remove('active'));
  const el = document.querySelector(selector);
  if (el) el.classList.add('active');
}

function switchPlatform(platform) {
  currentPlatform = platform;
  currentView = 'platform';
  const config = PLATFORMS[platform];
  setActiveNav('[data-platform="' + platform + '"]');
  document.getElementById('pageTitle').textContent = config.name + '内容生产';
  document.getElementById('pageSubtitle').textContent = config.desc;
  document.getElementById('platformBadge').textContent = config.badge;
  document.getElementById('generateBtn').style.display = '';
  showWorkspace('day');
  renderDay();
}

function switchPage(page) {
  currentView = page;
  setActiveNav('[data-page="' + page + '"]');
  document.getElementById('generateBtn').style.display = (page === 'history' || page === 'calendar') ? '' : 'none';

  if (page === 'calendar') {
    document.getElementById('pageTitle').textContent = '发布日历';
    document.getElementById('pageSubtitle').textContent = '一眼看清哪天哪个平台还空着';
    document.getElementById('platformBadge').textContent = '📅 日历';
    showWorkspace('calendar');
    renderCalendar();
  } else if (page === 'risk') {
    document.getElementById('pageTitle').textContent = '发布前检查';
    document.getElementById('pageSubtitle').textContent = '扫描敏感词与平台规范，避免发布后被限流';
    document.getElementById('platformBadge').textContent = '🛡 检查';
    showWorkspace('risk');
    renderRiskPanel();
  } else if (page === 'history') {
    document.getElementById('pageTitle').textContent = '历史内容';
    document.getElementById('pageSubtitle').textContent = '搜索、筛选和管理所有已生成的内容';
    document.getElementById('platformBadge').textContent = '🕐 历史';
    showWorkspace('history');
    renderHistory();
  } else {
    document.getElementById('pageTitle').textContent = '素材库';
    document.getElementById('pageSubtitle').textContent = '沉淀母版素材、卖点和金句，生成时直接调用';
    document.getElementById('platformBadge').textContent = '📚 素材';
    showWorkspace('materials');
    renderMaterials();
  }
}

function showWorkspace(type) {
  const day = document.getElementById('dayContent');
  const dateBar = document.querySelector('.date-bar');
  const history = document.getElementById('historyPanel');
  const materials = document.getElementById('materialsPanel');
  const calendar = document.getElementById('calendarPanel');
  day.style.display = type === 'day' ? 'block' : 'none';
  dateBar.style.display = type === 'day' ? 'flex' : 'none';
  history.style.display = type === 'history' ? 'block' : 'none';
  materials.style.display = type === 'materials' ? 'block' : 'none';
  calendar.style.display = type === 'calendar' ? 'block' : 'none';
  const riskPanel = document.getElementById('riskPanel');
  if (riskPanel) riskPanel.style.display = type === 'risk' ? 'block' : 'none';
}

// ========== 日期交互 ==========
function bindDateEvents() {
  document.getElementById('datePicker').addEventListener('change', e => {
    if (e.target.value) { selectedDate = e.target.value; renderDay(); }
  });
  document.getElementById('prevDay').addEventListener('click', () => {
    selectedDate = shiftDate(selectedDate, -1);
    document.getElementById('datePicker').value = selectedDate;
    renderDay();
  });
  document.getElementById('nextDay').addEventListener('click', () => {
    selectedDate = shiftDate(selectedDate, 1);
    document.getElementById('datePicker').value = selectedDate;
    renderDay();
  });
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedDate = shiftDate(todayStr(), Number(btn.dataset.offset));
      document.getElementById('datePicker').value = selectedDate;
      renderDay();
    });
  });
  document.getElementById('backToToday').addEventListener('click', () => {
    selectedDate = todayStr();
    document.getElementById('datePicker').value = selectedDate;
    renderDay();
  });
}

// ========== 当日内容渲染 ==========
function renderDay() {
  document.getElementById('dateWeekday').textContent = weekdayOf(selectedDate);
  document.getElementById('dayTitle').textContent = formatDate(selectedDate) + ' 内容安排';

  const today = todayStr();
  const offsets = { '-1': shiftDate(today, -1), '0': today, '1': shiftDate(today, 1) };
  document.querySelectorAll('.quick-btn').forEach(btn => {
    btn.classList.toggle('active', offsets[btn.dataset.offset] === selectedDate);
  });

  const items = allContent
    .filter(c => c.platform === currentPlatform && c.date === selectedDate)
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));

  document.getElementById('dayCount').textContent = '共 ' + items.length + ' 条';
  const tipEl = document.getElementById('platformTip');
  if (tipEl) tipEl.textContent = PLATFORMS[currentPlatform].tip;

  const otherCount = allContent.filter(c => c.platform !== currentPlatform && c.date === selectedDate).length;
  const crossEl = document.getElementById('crossPlatformHint');
  if (crossEl) {
    if (otherCount) {
      crossEl.innerHTML = '这一天其他平台还有 <b>' + otherCount + '</b> 条内容 <button class="link-btn" id="goHistoryToday">去查看</button>';
      crossEl.style.display = 'block';
      document.getElementById('goHistoryToday').addEventListener('click', () => {
        historyFilter = { q: '', platform: 'all', status: 'all', date: selectedDate };
        document.getElementById('histSearch').value = '';
        document.getElementById('histPlatform').value = 'all';
        document.getElementById('histStatus').value = 'all';
        document.getElementById('histDate').value = selectedDate;
        switchPage('history');
      });
    } else {
      crossEl.style.display = 'none';
    }
  }

  const list = document.getElementById('contentList');
  if (items.length === 0) {
    list.innerHTML =
      '<div class="empty-state">' +
        '<div class="empty-icon">📝</div>' +
        '<h3>这一天还没有内容</h3>' +
        '<p>点击右上角「一键生成」批量出稿，或「新建内容」手动写</p>' +
      '</div>';
    return;
  }

  list.innerHTML = items.map(item => {
    const preview = getPreview(item);
    const st = STATUS[item.status] || STATUS.draft;
    return '<div class="content-card" data-id="' + item.id + '">' +
        '<div class="card-type type-' + item.type + '">' + (TYPE_ICON[item.type] || '📄') + '</div>' +
        '<div class="card-main">' +
          '<div class="card-title">' + escapeHtml(item.title) + '</div>' +
          '<div class="card-meta">' +
            '<span class="status-chip ' + st.cls + '">' + st.label + '</span>' +
            riskBadge(item) +
            '<span>' + escapeHtml(preview) + '</span>' +
            '<span>·</span>' +
            '<span>' + escapeHtml(item.createdAt || '') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="card-actions">' +
          '<button class="icon-btn status" title="切换状态">●</button>' +
          '<button class="icon-btn cover" title="生成封面">🖼</button>' +
          '<button class="icon-btn edit" title="编辑">✎</button>' +
          '<button class="icon-btn copy" title="复制全文">⧉</button>' +
          '<button class="icon-btn delete" title="删除">🗑</button>' +
        '</div>' +
      '</div>';
  }).join('');

  bindCardActions(list, renderDay);
}

function bindCardActions(root, refresh) {
  root.querySelectorAll('.content-card').forEach(card => {
    const id = card.dataset.id;
    const item = allContent.find(c => c.id === id);
    if (card.querySelector('.edit')) card.querySelector('.edit').addEventListener('click', () => {
      if (item) currentPlatform = item.platform;
      openContentModal(id);
    });
    if (card.querySelector('.copy')) card.querySelector('.copy').addEventListener('click', () => copyItem(id));
    if (card.querySelector('.cover')) card.querySelector('.cover').addEventListener('click', () => {
      if (item) openCoverPanel(item);
    });
    if (card.querySelector('.status')) card.querySelector('.status').addEventListener('click', () => { cycleStatus(id); refresh(); });
    if (card.querySelector('.delete')) card.querySelector('.delete').addEventListener('click', () => {
      if (confirm('确定删除这条内容吗？')) {
        allContent = allContent.filter(c => c.id !== id);
        saveContents();
        refresh();
        showToast('已删除');
      }
    });
  });
}

function getPreview(item) {
  const cfg = PLATFORMS[item.platform];
  if (!cfg) return '暂无内容';
  const second = cfg.fields[1];
  const v = second ? item.data?.[second.key] : '';
  if (v) return String(v).replace(/\n/g, ' ').slice(0, 50);
  return TYPE_LABEL[item.type] || '内容';
}

const STATUS_CYCLE = ['draft', 'ready', 'published'];
function cycleStatus(id) {
  const item = allContent.find(c => c.id === id);
  if (!item) return;
  const idx = STATUS_CYCLE.indexOf(item.status || 'draft');
  item.status = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
  item.updatedAt = nowTime();
  if (item.status === 'published' && !item.publishedAt) item.publishedAt = todayStr();
  saveContents();
  showToast('已标记为「' + STATUS[item.status].label + '」');
}

function itemToText(item) {
  const cfg = PLATFORMS[item.platform];
  if (!cfg) return item.title || '';
  const head = '【' + cfg.name + '】' + formatDate(item.date) + '\n\n';
  const body = cfg.fields
    .filter(f => item.data?.[f.key])
    .map(f => '【' + f.label + '】\n' + item.data[f.key])
    .join('\n\n');
  return head + body;
}

function copyText(text, onOk) {
  navigator.clipboard.writeText(text).then(
    () => { if (onOk) onOk(); },
    () => showToast('复制失败，请手动选取文本')
  );
}
function copyItem(id) {
  const item = allContent.find(c => c.id === id);
  if (!item) return;
  copyText(itemToText(item), () => showToast('已复制全文'));
}

// ========== 内容弹窗 ==========
function openContentModal(id) {
  editingId = id || null;
  const modal = document.getElementById('contentModal');
  const titleEl = document.getElementById('contentModalTitle');
  const deleteBtn = document.getElementById('deleteContentBtn');
  const fieldsEl = document.getElementById('dynamicFields');
  const platform = PLATFORMS[currentPlatform];

  let item = null;
  if (editingId) {
    item = allContent.find(c => c.id === editingId);
    if (!item) return;
    titleEl.textContent = '编辑内容 · ' + platform.name;
    deleteBtn.style.display = 'block';
  } else {
    titleEl.textContent = '新建内容 · ' + platform.name + ' · ' + formatDate(selectedDate);
    deleteBtn.style.display = 'none';
  }

  fieldsEl.innerHTML = platform.fields.map(f => {
    const val = item?.data?.[f.key] || '';
    const req = f.required ? ' *' : '';
    if (f.type === 'textarea') {
      return '<label class="form-label">' + f.label + req + '</label>' +
        '<textarea class="form-input" data-key="' + f.key + '" rows="' + (f.rows || 4) + '" placeholder="' + f.ph + '">' + escapeHtml(val) + '</textarea>';
    }
    return '<label class="form-label">' + f.label + req + '</label>' +
      '<input class="form-input" data-key="' + f.key + '" value="' + escapeHtml(val) + '" placeholder="' + f.ph + '">';
  }).join('');

  document.getElementById('contentType').value = item?.type || 'full';
  const statusSel = document.getElementById('contentStatus');
  if (statusSel) statusSel.value = item?.status || 'draft';
  modal.classList.add('show');
  setTimeout(() => { const first = fieldsEl.querySelector('input,textarea'); if (first) first.focus(); }, 50);
}

function closeContentModal() {
  document.getElementById('contentModal').classList.remove('show');
  editingId = null;
}

async function saveContent() {
  const platform = PLATFORMS[currentPlatform];
  const fieldsEl = document.getElementById('dynamicFields');
  const data = {};
  let firstValue = '';

  for (const f of platform.fields) {
    const el = fieldsEl.querySelector('[data-key="' + f.key + '"]');
    const val = el ? el.value.trim() : '';
    data[f.key] = val;
    if (!firstValue && val) firstValue = val;
    if (f.required && !val) {
      showToast('请填写「' + f.label + '」');
      if (el) el.focus();
      return;
    }
  }

  const type = document.getElementById('contentType').value;
  const status = (document.getElementById('contentStatus') || {}).value || 'draft';
  const title = titleOf({ platform: currentPlatform, data: data, title: firstValue });
  const wasEditing = !!editingId;

  if (wasEditing) {
    const item = allContent.find(c => c.id === editingId);
    if (item) {
      item.data = data;
      item.title = title;
      item.type = type;
      item.status = status;
      item.updatedAt = nowTime();
    }
  } else {
    allContent.push({
      id: genId(), platform: currentPlatform, date: selectedDate,
      type: type, status: status, title: title, data: data,
      createdAt: nowTime(), updatedAt: nowTime()
    });
  }

  saveContents();
  closeContentModal();
  renderDay();
  if (currentView === 'history') renderHistory();
  if (currentView === 'risk') renderRiskPanel();

  // 保存后做风险提示（不阻断保存）
  const saved = allContent.find(c => c.id === (wasEditing ? editingId : allContent[allContent.length - 1].id))
    || allContent[allContent.length - 1];
  const issues = saved ? scanContent(saved) : [];
  if (issues.length) {
    const high = issues.some(i => i.level === 'high');
    showToast((high ? '⚠ 有风险：' : '提示：') + issues.map(i => i.category).join('、'));
  } else {
    showToast(wasEditing ? '已保存修改' : '已新建内容');
  }
}

async function deleteContent() {
  if (!editingId) return;
  if (!confirm('确定删除这条内容吗？')) return;
  allContent = allContent.filter(c => c.id !== editingId);
  saveContents();
  closeContentModal();
  renderDay();
  if (currentView === 'history') renderHistory();
  showToast('已删除');
}

// ========== 内容风险预检（敏感词 / 平台规范） ==========
// 说明：本地词库，覆盖常见的平台审核雷区。不是官方词库，只做发布前提醒。
const RISK_WORDS = {
  // 绝对化用语（广告法，抖音/小红书/公众号都严格限制）
  absolute: {
    label: '绝对化用语',
    level: 'high',
    hint: '广告法明令禁止，易被限流或处罚',
    words: ['最好', '最佳', '最强', '最高级', '最便宜', '最低价', '第一品牌', '国家级', '世界级',
            '顶级', '极致', '唯一', '独家', '首选', '万能', '永久', '100%', '百分百', '绝对',
            '彻底根治', '永不复发', '史上最', '全网最']
  },
  // 医疗功效（非医疗类账号严禁）
  medical: {
    label: '医疗功效宣称',
    level: 'high',
    hint: '非医疗资质账号发布此类内容会被直接删除',
    words: ['治疗', '治愈', '根治', '药到病除', '包治', '疗效', '抗癌', '降血压', '降血糖',
            '壮阳', '丰胸', '减肥特效', '无副作用', '祖传秘方']
  },
  // 金融收益承诺
  finance: {
    label: '金融收益承诺',
    level: 'high',
    hint: '涉及收益承诺需持牌，普通账号会被封',
    words: ['稳赚', '包赚', '保本', '保收益', '零风险', '躺赚', '日入过万', '月入十万',
            '一夜暴富', '内幕消息', '稳赚不赔']
  },
  // 诱导互动（平台限流重灾区）
  induce: {
    label: '诱导互动',
    level: 'medium',
    hint: '抖音/小红书会限流，建议改为自然引导',
    words: ['点赞过万', '点赞超过', '转发抽奖', '评论区扣1', '关注后才能看', '不转不是中国人',
            '速转', '紧急扩散', '分享给10个人']
  },
  // 引流到站外
  diversion: {
    label: '站外引流',
    level: 'medium',
    hint: '直接留微信号/二维码容易被限流，建议用主页简介',
    words: ['加微信', '加V', '加vx', '私信我拿', '扫码进群', 'QQ群', '淘宝搜', '拼多多搜']
  },
  // 低俗/擦边
  vulgar: {
    label: '低俗擦边',
    level: 'high',
    hint: '可能触发内容审核不通过',
    words: ['擦边', '福利图', '私房照', '激情']
  }
};

// 平台额外限制
const PLATFORM_RULES = {
  douyin: { maxTitle: 55, maxTags: 5, note: '标题建议不超过 55 字' },
  xiaohongshu: { maxTitle: 20, maxTags: 10, note: '笔记标题严格限 20 字' },
  shipinhao: { maxTitle: 16, maxTags: 10, note: '视频号描述建议简短' },
  bilibili: { maxTitle: 80, maxTags: 10, note: '标题上限 80 字' },
  wechat: { maxTitle: 64, maxTags: 0, note: '公众号标题上限 64 字' }
};

// 扫描单条内容，返回问题列表
function scanContent(item) {
  const issues = [];
  const cfg = PLATFORMS[item.platform];
  if (!cfg) return issues;

  const allText = cfg.fields
    .map(f => String(item.data?.[f.key] || ''))
    .join('\n');

  // 敏感词扫描
  for (const key of Object.keys(RISK_WORDS)) {
    const rule = RISK_WORDS[key];
    const hit = rule.words.filter(w => allText.includes(w));
    if (hit.length) {
      issues.push({
        type: 'word', category: rule.label, level: rule.level,
        hint: rule.hint, found: hit
      });
    }
  }

  // 标题长度
  const titleField = cfg.fields.find(f => f.required);
  if (titleField) {
    const t = String(item.data?.[titleField.key] || '');
    const limit = PLATFORM_RULES[item.platform];
    if (limit && t.length > limit.maxTitle) {
      issues.push({
        type: 'length', category: '标题超长', level: 'medium',
        hint: limit.note + '，当前 ' + t.length + ' 字', found: [t.slice(0, 24) + '…']
      });
    }
  }

  // 必填字段缺失
  const missing = cfg.fields.filter(f => f.required && !String(item.data?.[f.key] || '').trim());
  if (missing.length) {
    issues.push({
      type: 'missing', category: '必填字段为空', level: 'medium',
      hint: '发布前需补全', found: missing.map(f => f.label)
    });
  }

  return issues;
}

// 全局扫描：返回有问题的内容列表
function scanAll() {
  const results = [];
  allContent.forEach(item => {
    const issues = scanContent(item);
    if (issues.length) results.push({ item: item, issues: issues });
  });
  // 高危排前面
  results.sort((a, b) => {
    const rank = x => x.issues.some(i => i.level === 'high') ? 0 : 1;
    return rank(a) - rank(b);
  });
  return results;
}

// 渲染风险徽标（卡片上用）
function riskBadge(item) {
  const issues = scanContent(item);
  if (!issues.length) return '';
  const high = issues.some(i => i.level === 'high');
  return '<span class="risk-chip ' + (high ? 'high' : 'medium') + '" title="' +
    escapeHtml(issues.map(i => i.category).join('、')) + '">⚠ ' + issues.length + '</span>';
}

function bindRiskPanel() {
  const btn = document.getElementById('riskRescan');
  if (btn) btn.addEventListener('click', () => { renderRiskPanel(); showToast('已重新扫描'); });
}

function renderRiskPanel() {
  const results = scanAll();
  const stats = document.getElementById('riskStats');
  const list = document.getElementById('riskList');
  if (!stats || !list) return;

  const highCount = results.filter(r => r.issues.some(i => i.level === 'high')).length;

  stats.innerHTML =
    '<span class="stat">已扫描 <b>' + allContent.length + '</b> 条</span>' +
    '<span class="stat ' + (highCount ? 'ready' : '') + '">高危 <b>' + highCount + '</b> 条</span>' +
    '<span class="stat">有问题 <b>' + results.length + '</b> 条</span>';

  if (!results.length) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><h3>没有发现风险</h3>' +
      '<p>所有内容都没命中敏感词库和平台规范</p></div>';
    return;
  }

  list.innerHTML = results.map(r => {
    const item = r.item;
    const cfg = PLATFORMS[item.platform] || { name: item.platform, icon: '📄' };
    const st = STATUS[item.status] || STATUS.draft;
    const issuesHtml = r.issues.map(i =>
      '<div class="risk-issue ' + i.level + '">' +
        '<span class="risk-cat">' + escapeHtml(i.category) + '</span>' +
        '<span class="risk-words">' + escapeHtml(i.found.join(' / ')) + '</span>' +
        '<span class="risk-hint">' + escapeHtml(i.hint) + '</span>' +
      '</div>'
    ).join('');
    return '<div class="risk-row" data-id="' + item.id + '">' +
        '<div class="risk-row-head">' +
          '<span class="platform-chip">' + cfg.icon + ' ' + cfg.name + '</span>' +
          '<span class="status-chip ' + st.cls + '">' + st.label + '</span>' +
          '<span class="risk-title">' + escapeHtml(item.title || '') + '</span>' +
          '<span class="risk-date">' + escapeHtml(item.date || '') + '</span>' +
          '<button class="btn btn-sm btn-secondary" data-act="fix">去修改</button>' +
        '</div>' +
        '<div class="risk-issues">' + issuesHtml + '</div>' +
      '</div>';
  }).join('');

  list.querySelectorAll('.risk-row').forEach(row => {
    const id = row.dataset.id;
    const item = allContent.find(c => c.id === id);
    row.querySelector('[data-act="fix"]').addEventListener('click', () => {
      if (!item) return;
      currentPlatform = item.platform;
      openContentModal(id);
    });
  });
}

// ========== 拖拽改期 ==========
// 拖动日历格子里的内容到另一天，直接改发布日期
let dragSourceId = null;

function bindDragDrop(grid) {
  // 可拖动元素：当天明细里的行
  document.querySelectorAll('.cal-detail-row').forEach(row => {
    row.setAttribute('draggable', 'true');
    row.addEventListener('dragstart', e => {
      dragSourceId = row.dataset.id;
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragSourceId);
    });
    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      dragSourceId = null;
    });
  });

  // 放置目标：日历格子
  grid.querySelectorAll('.cal-cell').forEach(cell => {
    cell.addEventListener('dragover', e => {
      if (!dragSourceId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      cell.classList.add('drop-target');
    });
    cell.addEventListener('dragleave', () => {
      cell.classList.remove('drop-target');
    });
    cell.addEventListener('drop', e => {
      e.preventDefault();
      cell.classList.remove('drop-target');
      const id = dragSourceId || e.dataTransfer.getData('text/plain');
      if (!id) return;
      const item = allContent.find(c => c.id === id);
      if (!item) return;
      const newDate = cell.dataset.date;
      if (!newDate || newDate === item.date) return;
      const oldDate = item.date;
      item.date = newDate;
      item.updatedAt = nowTime();
      saveContents();
      calSelectedDate = newDate;
      renderCalendar();
      if (currentView === 'day') renderDay();
      showToast('已从 ' + formatDate(oldDate) + ' 移到 ' + formatDate(newDate));
    });
  });
}

// ========== 发布时段热力图 ==========
// 各平台高流量时段（基于公开运营经验的通用建议，非实时数据）
const BEST_HOURS = {
  douyin:      [7, 12, 18, 19, 20, 21, 22],
  xiaohongshu: [7, 8, 11, 12, 18, 19, 20, 21, 22],
  shipinhao:   [7, 8, 12, 18, 19, 20, 21],
  bilibili:    [12, 18, 19, 20, 21, 22, 23],
  wechat:      [7, 8, 12, 18, 21, 22]
};

// 平台时段强度：0 无建议，1 一般，2 推荐，3 黄金
function hourStrength(platform, hour) {
  const hours = BEST_HOURS[platform] || [];
  if (!hours.includes(hour)) return 0;
  // 早晚高峰给更高权重
  if (hour >= 19 && hour <= 22) return 3;
  if (hour >= 11 && hour <= 13) return 2;
  if (hour === 7 || hour === 8) return 2;
  return 1;
}

function renderHourHeatmap() {
  const el = document.getElementById('hourHeatmap');
  if (!el) return;
  const platform = currentPlatform || 'douyin';

  let html = '<div class="heatmap-head"><span>时段</span>';
  for (let h = 0; h < 24; h++) {
    html += '<span class="hm-hour">' + h + '</span>';
  }
  html += '</div>';

  html += '<div class="heatmap-row"><span class="hm-label">' + PLATFORMS[platform].icon + ' ' + PLATFORMS[platform].name + '</span>';
  for (let h = 0; h < 24; h++) {
    const s = hourStrength(platform, h);
    html += '<span class="hm-cell lv' + s + '" title="' + h + ':00 · ' +
      (s === 3 ? '黄金时段' : s === 2 ? '推荐时段' : s === 1 ? '可选' : '低流量') + '"></span>';
  }
  html += '</div>';

  const golden = BEST_HOURS[platform].filter(h => hourStrength(platform, h) === 3);
  html += '<div class="heatmap-tip">黄金时段：' +
    golden.map(h => h + ':00').join('、') + ' · 深色越深越推荐</div>';

  el.innerHTML = html;
}

// ========== 发布日历（月视图） ==========
// 视图状态：当前显示的年月
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth(); // 0-11
// 选中日期，用于下方明细面板
let calSelectedDate = '';

function pad2(n) { return String(n).padStart(2, '0'); }

function monthKey(y, m) { return y + '-' + pad2(m + 1); }

// 某天某平台的内容数量与状态摘要
function dayPlatformSummary(dateStr, platform) {
  const items = allContent.filter(c => c.date === dateStr && c.platform === platform);
  if (!items.length) return null;
  const statuses = items.map(c => c.status || 'draft');
  let state = 'draft';
  if (statuses.every(s => s === 'published')) state = 'published';
  else if (statuses.some(s => s === 'ready' || s === 'published')) state = 'ready';
  return { count: items.length, state: state };
}

function bindCalendar() {
  document.getElementById('calToday').addEventListener('click', () => {
    const d = new Date();
    calYear = d.getFullYear();
    calMonth = d.getMonth();
    calSelectedDate = todayStr();
    renderCalendar();
  });
  document.getElementById('calPrevMonth').addEventListener('click', () => {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    renderCalendar();
  });
  document.getElementById('calNextMonth').addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  });
}

function renderCalendar() {
  const title = calYear + ' 年 ' + (calMonth + 1) + ' 月';
  document.getElementById('calTitle').textContent = title;

  // 本月第一天是周几、本月天数
  const first = new Date(calYear, calMonth, 1);
  const firstWeekday = first.getDay(); // 0=周日
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();

  // 日历从周一开始显示，所以偏移量要换算
  const offset = (firstWeekday + 6) % 7;
  const prevMonthDays = new Date(calYear, calMonth, 0).getDate();

  const cells = [];
  // 上个月补位
  for (let i = offset - 1; i >= 0; i--) {
    const d = prevMonthDays - i;
    const pm = calMonth === 0 ? 11 : calMonth - 1;
    const py = calMonth === 0 ? calYear - 1 : calYear;
    cells.push({ date: py + '-' + pad2(pm + 1) + '-' + pad2(d), day: d, outside: true });
  }
  // 本月
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: monthKey(calYear, calMonth) + '-' + pad2(d), day: d, outside: false });
  }
  // 下个月补位到整行
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    const nm = calMonth === 11 ? 0 : calMonth + 1;
    const ny = calMonth === 11 ? calYear + 1 : calYear;
    cells.push({ date: ny + '-' + pad2(nm + 1) + '-' + pad2(nextDay), day: nextDay, outside: true });
    nextDay++;
  }

  const today = todayStr();

  // 本月统计
  const monthItems = allContent.filter(c => String(c.date || '').startsWith(monthKey(calYear, calMonth)));
  const monthStats = { total: monthItems.length, draft: 0, ready: 0, published: 0, days: new Set() };
  monthItems.forEach(c => {
    monthStats[c.status || 'draft'] = (monthStats[c.status || 'draft'] || 0) + 1;
    monthStats.days.add(c.date);
  });
  document.getElementById('calStats').innerHTML =
    '<span class="stat">本月 <b>' + monthStats.total + '</b> 条</span>' +
    '<span class="stat draft">草稿 <b>' + monthStats.draft + '</b></span>' +
    '<span class="stat ready">待发布 <b>' + monthStats.ready + '</b></span>' +
    '<span class="stat published">已发布 <b>' + monthStats.published + '</b></span>' +
    '<span class="stat">有内容 <b>' + monthStats.days.size + '</b> 天</span>';

  const grid = document.getElementById('calGrid');
  grid.innerHTML = cells.map(cell => {
    const isToday = cell.date === today;
    const isSelected = cell.date === calSelectedDate;
    const dayItems = allContent.filter(c => c.date === cell.date);

    // 每个平台的小圆点
    const dots = PLATFORM_IDS.map(p => {
      const s = dayPlatformSummary(cell.date, p);
      if (!s) return '';
      const cfg = PLATFORMS[p];
      return '<span class="cal-dot ' + s.state + '" title="' + cfg.name + ' · ' + s.count + ' 条">' + cfg.icon + '</span>';
    }).join('');

    const cls = ['cal-cell'];
    if (cell.outside) cls.push('outside');
    if (isToday) cls.push('today');
    if (isSelected) cls.push('selected');
    if (dayItems.length) cls.push('has-content');

    return '<div class="' + cls.join(' ') + '" data-date="' + cell.date + '">' +
        '<div class="cal-day">' + cell.day + '</div>' +
        '<div class="cal-dots">' + dots + '</div>' +
        (dayItems.length ? '<div class="cal-count">' + dayItems.length + '</div>' : '') +
      '</div>';
  }).join('');

  // 点击格子 → 显示该天明细
  grid.querySelectorAll('.cal-cell').forEach(el => {
    el.addEventListener('click', () => {
      calSelectedDate = el.dataset.date;
      renderCalendar();
      renderCalDetail();
    });
  });

  renderCalDetail();
  // 明细渲染完后绑定拖拽
  bindDragDrop(grid);
  renderHourHeatmap();
}

// 日历下方的当天明细
function renderCalDetail() {
  const el = document.getElementById('calDetail');
  const date = calSelectedDate;

  if (!date) {
    el.innerHTML = '<div class="cal-detail-empty">点击日历上的某一天，查看当天的内容安排</div>';
    return;
  }

  const items = allContent
    .filter(c => c.date === date)
    .sort((a, b) => PLATFORM_IDS.indexOf(a.platform) - PLATFORM_IDS.indexOf(b.platform));

  const head = '<div class="cal-detail-head">' +
      '<h3>' + formatDate(date) + ' ' + weekdayOf(date) + '</h3>' +
      '<span class="day-count">共 ' + items.length + ' 条</span>' +
      '<button class="btn btn-primary btn-sm" data-act="gen-day">+ 给这天加内容</button>' +
    '</div>';

  if (items.length === 0) {
    el.innerHTML = head + '<div class="cal-detail-empty">这天还没有安排内容</div>';
    el.querySelector('[data-act="gen-day"]').addEventListener('click', () => {
      selectedDate = date;
      document.getElementById('datePicker').value = date;
      openGenerate();
    });
    return;
  }

  const rows = items.map(item => {
    const cfg = PLATFORMS[item.platform] || { name: item.platform, icon: '📄' };
    const st = STATUS[item.status] || STATUS.draft;
    return '<div class="cal-detail-row" data-id="' + item.id + '">' +
        '<span class="platform-chip">' + cfg.icon + ' ' + cfg.name + '</span>' +
        '<span class="status-chip ' + st.cls + '">' + st.label + '</span>' +
        '<span class="cal-detail-title">' + escapeHtml(item.title || '') + '</span>' +
        '<span class="cal-detail-actions">' +
          '<button class="icon-btn status" title="切换状态">●</button>' +
          '<button class="icon-btn cover" title="生成封面">🖼</button>' +
          '<button class="icon-btn edit" title="编辑">✎</button>' +
          '<button class="icon-btn copy" title="复制全文">⧉</button>' +
        '</span>' +
      '</div>';
  }).join('');

  el.innerHTML = head + '<div class="cal-detail-list">' + rows + '</div>';

  el.querySelector('[data-act="gen-day"]').addEventListener('click', () => {
    selectedDate = date;
    document.getElementById('datePicker').value = date;
    openGenerate();
  });

  el.querySelectorAll('.cal-detail-row').forEach(row => {
    const id = row.dataset.id;
    const item = allContent.find(c => c.id === id);
    row.querySelector('.status').addEventListener('click', () => {
      cycleStatus(id);
      renderCalendar();
      if (currentView === 'history') renderHistory();
    });
    row.querySelector('.edit').addEventListener('click', () => {
      if (item) currentPlatform = item.platform;
      openContentModal(id);
    });
    row.querySelector('.copy').addEventListener('click', () => copyItem(id));
    const coverBtn = row.querySelector('.cover');
    if (coverBtn) coverBtn.addEventListener('click', () => { if (item) openCoverPanel(item); });
  });
}

// ========== 历史内容页 ==========
function bindHistory() {
  const search = document.getElementById('histSearch');
  const platform = document.getElementById('histPlatform');
  const status = document.getElementById('histStatus');
  const date = document.getElementById('histDate');

  const refresh = () => {
    historyFilter.q = search.value.trim().toLowerCase();
    historyFilter.platform = platform.value;
    historyFilter.status = status.value;
    historyFilter.date = date.value;
    renderHistory();
  };
  search.addEventListener('input', refresh);
  platform.addEventListener('change', refresh);
  status.addEventListener('change', refresh);
  date.addEventListener('change', refresh);
  document.getElementById('histReset').addEventListener('click', () => {
    search.value = ''; platform.value = 'all'; status.value = 'all'; date.value = '';
    refresh();
  });
  document.getElementById('histExport').addEventListener('click', exportFiltered);
}

function filteredContents() {
  const q = historyFilter.q;
  return allContent.filter(c => {
    if (historyFilter.platform !== 'all' && c.platform !== historyFilter.platform) return false;
    if (historyFilter.status !== 'all' && (c.status || 'draft') !== historyFilter.status) return false;
    if (historyFilter.date && c.date !== historyFilter.date) return false;
    if (q) {
      const hay = (c.title || '') + ' ' + Object.values(c.data || {}).join(' ');
      if (!hay.toLowerCase().includes(q)) return false;
    }
    return true;
  }).sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}

function renderHistory() {
  const items = filteredContents();
  const counts = { all: allContent.length, draft: 0, ready: 0, published: 0 };
  allContent.forEach(c => { counts[c.status || 'draft'] = (counts[c.status || 'draft'] || 0) + 1; });

  document.getElementById('histStats').innerHTML =
    '<span class="stat">共 <b>' + allContent.length + '</b> 条</span>' +
    '<span class="stat draft">草稿 <b>' + counts.draft + '</b></span>' +
    '<span class="stat ready">待发布 <b>' + counts.ready + '</b></span>' +
    '<span class="stat published">已发布 <b>' + counts.published + '</b></span>' +
    '<span class="stat">当前筛选 <b>' + items.length + '</b> 条</span>';

  const list = document.getElementById('histList');
  if (items.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><h3>没有匹配的内容</h3><p>换个关键词，或点击「重置」清空筛选条件</p></div>';
    return;
  }

  list.innerHTML = items.map(item => {
    const cfg = PLATFORMS[item.platform] || { name: item.platform, icon: '📄' };
    const st = STATUS[item.status] || STATUS.draft;
    return '<div class="content-card hist-card" data-id="' + item.id + '">' +
        '<div class="card-type type-' + item.type + '">' + (TYPE_ICON[item.type] || '📄') + '</div>' +
        '<div class="card-main">' +
          '<div class="card-title">' + escapeHtml(item.title) + '</div>' +
          '<div class="card-meta">' +
            '<span class="platform-chip">' + cfg.icon + ' ' + cfg.name + '</span>' +
            '<span class="status-chip ' + st.cls + '">' + st.label + '</span>' +
            riskBadge(item) +
            '<span>' + escapeHtml(item.date || '') + '</span>' +
            '<span>·</span>' +
            '<span>' + escapeHtml(TYPE_LABEL[item.type] || '') + '</span>' +
          '</div>' +
          '<div class="hist-preview">' + escapeHtml(getPreview(item)) + '</div>' +
        '</div>' +
        '<div class="card-actions">' +
          '<button class="icon-btn status" title="切换状态">●</button>' +
          '<button class="icon-btn cover" title="生成封面">🖼</button>' +
          '<button class="icon-btn edit" title="编辑">✎</button>' +
          '<button class="icon-btn copy" title="复制全文">⧉</button>' +
          '<button class="icon-btn delete" title="删除">🗑</button>' +
        '</div>' +
      '</div>';
  }).join('');

  bindCardActions(list, () => { renderHistory(); renderDay(); });
}

// 把当前筛选结果导出为 Markdown
async function exportFiltered() {
  const items = filteredContents();
  if (items.length === 0) { showToast('当前筛选没有内容可导出'); return; }

  const md = items.map(item => {
    const cfg = PLATFORMS[item.platform] || { name: item.platform };
    const st = STATUS[item.status] || STATUS.draft;
    const lines = ['## ' + (cfg.name || '') + ' · ' + (item.date || '') + ' · ' + st.label, ''];
    lines.push('### ' + (item.title || '未命名'));
    lines.push('');
    Object.entries(item.data || {}).forEach(([k, v]) => {
      if (!v) return;
      const field = (PLATFORMS[item.platform]?.fields || []).find(f => f.key === k);
      lines.push('**' + (field ? field.label : k) + '**');
      lines.push('');
      lines.push(v);
      lines.push('');
    });
    return lines.join('\n');
  }).join('\n---\n\n');

  const header = '# 内容导出 · ' + items.length + ' 条\n\n导出时间：' + new Date().toLocaleString('zh-CN') + '\n\n';
  const res = await window.electronAPI.dialog.save({
    title: '导出内容',
    defaultPath: '内容导出-' + todayStr() + '.md',
    filters: [{ name: 'Markdown', extensions: ['md'] }, { name: '文本文件', extensions: ['txt'] }]
  });
  if (res.canceled || !res.filePath) return;
  const w = await window.electronAPI.file.write(res.filePath, header + md);
  showToast(w.success ? '已导出 ' + items.length + ' 条内容' : '导出失败：' + w.error);
}

// ========== 素材库页 ==========
function bindMaterials() {
  document.getElementById('addMaterialBtn').addEventListener('click', () => openMaterialModal());
  document.getElementById('closeMaterialModal').addEventListener('click', closeMaterialModal);
  document.getElementById('materialModal').addEventListener('click', e => {
    if (e.target.id === 'materialModal') closeMaterialModal();
  });
  document.getElementById('saveMaterialBtn').addEventListener('click', saveMaterial);
  document.getElementById('materialSearch').addEventListener('input', renderMaterials);
  document.getElementById('materialKind').addEventListener('change', renderMaterials);
}

const MATERIAL_KINDS = {
  source: { label: '母版素材', icon: '📄' },
  selling: { label: '卖点', icon: '💡' },
  quote: { label: '金句', icon: '✨' },
  title: { label: '爆款标题', icon: '🔥' }
};

let editingMaterialId = null;

function openMaterialModal(id) {
  editingMaterialId = id || null;
  const m = id ? allMaterials.find(x => x.id === id) : null;
  document.getElementById('materialModalTitle').textContent = m ? '编辑素材' : '新建素材';
  document.getElementById('materialKind').value = m?.kind || 'source';
  document.getElementById('materialTitle').value = m?.title || '';
  document.getElementById('materialContent').value = m?.content || '';
  document.getElementById('deleteMaterialBtn').style.display = m ? 'block' : 'none';
  document.getElementById('materialModal').classList.add('show');
}

function closeMaterialModal() {
  document.getElementById('materialModal').classList.remove('show');
  editingMaterialId = null;
}

function saveMaterial() {
  const kind = document.getElementById('materialKind').value;
  const title = document.getElementById('materialTitle').value.trim();
  const content = document.getElementById('materialContent').value.trim();
  if (!content) { showToast('请填写素材内容'); return; }

  if (editingMaterialId) {
    const m = allMaterials.find(x => x.id === editingMaterialId);
    if (m) { m.kind = kind; m.title = title || content.slice(0, 20); m.content = content; m.updatedAt = nowTime(); }
  } else {
    allMaterials.push({
      id: genId(), kind: kind,
      title: title || content.slice(0, 20), content: content,
      createdAt: nowTime(), updatedAt: nowTime()
    });
  }
  saveMaterials();
  closeMaterialModal();
  renderMaterials();
  showToast('素材已保存');
}

function deleteMaterial(id) {
  if (!confirm('确定删除这条素材吗？')) return;
  allMaterials = allMaterials.filter(m => m.id !== id);
  saveMaterials();
  renderMaterials();
  closeMaterialModal();
  showToast('已删除');
}

function renderMaterials() {
  const q = (document.getElementById('materialSearch').value || '').trim().toLowerCase();
  const kind = document.getElementById('materialKindFilter').value;

  const items = allMaterials.filter(m => {
    if (kind !== 'all' && m.kind !== kind) return false;
    if (q && !((m.title || '') + ' ' + (m.content || '')).toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

  const list = document.getElementById('materialList');
  if (items.length === 0) {
    list.innerHTML = '<div class="empty-state"><div class="empty-icon">📚</div><h3>素材库还是空的</h3>' +
      '<p>把常用的母版素材、卖点、金句存进来，下次生成时直接勾选调用</p></div>';
    return;
  }

  list.innerHTML = items.map(m => {
    const k = MATERIAL_KINDS[m.kind] || MATERIAL_KINDS.source;
    return '<div class="material-card" data-id="' + m.id + '">' +
        '<div class="material-head">' +
          '<span class="material-kind">' + k.icon + ' ' + k.label + '</span>' +
          '<span class="material-title">' + escapeHtml(m.title || '') + '</span>' +
        '</div>' +
        '<div class="material-body">' + escapeHtml(m.content) + '</div>' +
        '<div class="material-actions">' +
          '<button class="btn btn-sm btn-secondary" data-act="use">用于生成</button>' +
          '<button class="btn btn-sm btn-secondary" data-act="edit">编辑</button>' +
          '<button class="btn btn-sm btn-secondary" data-act="delete">删除</button>' +
        '</div>' +
      '</div>';
  }).join('');

  list.querySelectorAll('.material-card').forEach(card => {
    const id = card.dataset.id;
    const m = allMaterials.find(x => x.id === id);
    card.querySelector('[data-act="use"]').addEventListener('click', () => {
      const src = document.getElementById('genSource');
      src.value = src.value.trim() ? src.value.trim() + '\n\n' + m.content : m.content;
      openGenerate();
    });
    card.querySelector('[data-act="edit"]').addEventListener('click', () => openMaterialModal(id));
    card.querySelector('[data-act="delete"]').addEventListener('click', () => deleteMaterial(id));
  });
}

// ========== 设置 ==========
// ========== 图片生成配置解析 ==========
// 图片通道模式：
//   follow  —— 跟随内容生成（仅当内容是自有 API Key 时有效，共用一个 Key）
//   custom  —— 单独配置（云服务模式下必须，因为云服务不提供图片生成）
//   none    —— 不启用 AI 生图（仍可上传本地图片做封面）
function getCoverMode() {
  const el = document.querySelector('input[name="coverMode"]:checked');
  return el ? el.value : 'follow';
}

// 解析当前实际生效的图片生成配置；返回 { ok, mode, baseUrl, apiKey, model, reason }
function resolveCoverConfig(src) {
  const s = src || settings || {};
  const mode = s.coverMode || 'follow';

  if (mode === 'none') {
    return { ok: false, mode: 'none', reason: '未启用 AI 生图，可上传本地图片做封面' };
  }

  if (mode === 'follow') {
    // 跟随内容通道：只有自有 API Key 模式才能复用
    const channel = s.aiChannel || 'cloud';
    if (channel !== 'custom') {
      return {
        ok: false, mode: 'follow',
        reason: '当前内容是「免密钥云服务」，该服务不提供图片生成。请切换到自有 API Key，或在下方单独配置图片 API。'
      };
    }
    const baseUrl = (s.aiBaseUrl || '').replace(/\/+$/, '');
    const apiKey = s.aiApiKey || '';
    if (!baseUrl || !apiKey) {
      return { ok: false, mode: 'follow', reason: '自有 API Key 尚未填写完整（Base URL 或 Key 为空）' };
    }
    return {
      ok: true, mode: 'follow',
      baseUrl: baseUrl,
      apiKey: apiKey,
      model: s.aiImageModel || 'gpt-image-1'
    };
  }

  // custom
  const baseUrl = (s.coverBaseUrl || '').replace(/\/+$/, '');
  const apiKey = s.coverApiKey || '';
  if (!baseUrl || !apiKey) {
    return { ok: false, mode: 'custom', reason: '尚未填写图片 API 的 Base URL 或 Key' };
  }
  return {
    ok: true, mode: 'custom',
    baseUrl: baseUrl,
    apiKey: apiKey,
    model: s.coverModel || 'agnes-image-2.5-flash'
  };
}

// 界面联动：切换通道/模式时更新图片设置区
function refreshCoverSettingsUI() {
  const mode = getCoverMode();
  const channel = (document.querySelector('input[name="aiChannel"]:checked') || {}).value || 'cloud';

  const followBox = document.getElementById('coverFollowBox');
  const customBox = document.getElementById('coverCustomBox');
  const noneBox = document.getElementById('coverNoneBox');
  if (!followBox) return;

  followBox.style.display = mode === 'follow' ? '' : 'none';
  customBox.style.display = mode === 'custom' ? '' : 'none';
  noneBox.style.display = mode === 'none' ? '' : 'none';

  // 跟随模式下的提示
  const hint = document.getElementById('coverFollowHint');
  if (hint) {
    if (channel === 'custom') {
      const url = (document.getElementById('aiBaseUrl').value || '').trim() || '（未填）';
      hint.className = 'settings-hint ok';
      hint.textContent = '✓ 将复用上方自有 API Key：' + url;
    } else {
      hint.className = 'settings-hint warn';
      hint.textContent = '⚠ 当前内容是「免密钥云服务」，该服务不提供图片生成。请切换到「自有 API Key」，或改选「单独配置」。';
    }
  }

  // 若内容是自有 Key 且图片模型为空，给个默认值提示
  const imgModel = document.getElementById('aiImageModel');
  if (imgModel && !imgModel.value) imgModel.placeholder = 'gpt-image-1 / dall-e-3 / flux 等';
}

// 切换图片通道模式
function switchCoverMode() {
  refreshCoverSettingsUI();
}

function switchAIChannel() {
  const channel = document.querySelector('input[name="aiChannel"]:checked')?.value || 'cloud';
  document.getElementById('cloudSettings').style.display = channel === 'cloud' ? '' : 'none';
  document.getElementById('customSettings').style.display = channel === 'custom' ? '' : 'none';
  refreshCoverSettingsUI();
}

function collectSettingsForm() {
  const channel = document.querySelector('input[name="aiChannel"]:checked')?.value || 'cloud';
  return {
    aiChannel: channel,
    cloudModel: document.getElementById('cloudModel').value || 'auto',
    cloudEndpoint: document.getElementById('cloudEndpoint').value.trim(),
    cloudPublishableKey: document.getElementById('cloudPublishableKey').value.trim(),
    aiProvider: document.getElementById('aiProvider').value,
    aiBaseUrl: document.getElementById('aiBaseUrl').value.trim(),
    aiModel: document.getElementById('aiModel').value.trim(),
    aiApiKey: document.getElementById('aiApiKey').value.trim(),
    coverMode: getCoverMode(),
    aiImageModel: (document.getElementById('aiImageModel') || {}).value ? document.getElementById('aiImageModel').value.trim() : '',
    coverBaseUrl: (document.getElementById('coverBaseUrl') || {}).value ? document.getElementById('coverBaseUrl').value.trim() : '',
    coverModel: (document.getElementById('coverModel') || {}).value ? document.getElementById('coverModel').value.trim() : '',
    coverApiKey: (document.getElementById('coverApiKey') || {}).value ? document.getElementById('coverApiKey').value.trim() : '',
    author: document.getElementById('authorName').value.trim(),
    theme: 'light'
  };
}

async function loadModels() {
  const sel = document.getElementById('cloudModel');
  const res = await window.electronAPI.ai.models();
  if (!res.success || !res.models || !res.models.length) return;
  const current = settings.cloudModel || 'auto';
  sel.innerHTML = '';
  res.models.filter(m => !m.disabled).forEach(m => {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.name + (m.credits ? ' · ' + m.credits : '');
    sel.appendChild(opt);
  });
  if (Array.from(sel.options).some(o => o.value === current)) sel.value = current;
}

async function fillSettingsForm() {
  const channel = settings.aiChannel || 'cloud';
  const radio = document.querySelector('input[name="aiChannel"][value="' + channel + '"]');
  if (radio) radio.checked = true;
  switchAIChannel();

  document.getElementById('authorName').value = settings.author || '';
  document.getElementById('aiProvider').value = settings.aiProvider || 'deepseek';
  document.getElementById('aiBaseUrl').value = settings.aiBaseUrl || 'https://api.deepseek.com/v1';
  document.getElementById('aiModel').value = settings.aiModel || 'deepseek-chat';
  document.getElementById('aiApiKey').value = settings.aiApiKey || '';
  // 图片通道模式：老用户默认跟随
  const coverMode = settings.coverMode || 'follow';
  const modeRadio = document.querySelector('input[name="coverMode"][value="' + coverMode + '"]');
  if (modeRadio) modeRadio.checked = true;
  const imgModelEl = document.getElementById('aiImageModel');
  if (imgModelEl) imgModelEl.value = settings.aiImageModel || '';
  document.getElementById('coverBaseUrl').value = settings.coverBaseUrl || 'https://apihub.agnes-ai.cn/v1';
  document.getElementById('coverModel').value = settings.coverModel || 'agnes-image-2.5-flash';
  document.getElementById('coverApiKey').value = settings.coverApiKey || '';

  try {
    const cfg = await window.electronAPI.cloudConfig();
    document.getElementById('cloudEndpoint').value = settings.cloudEndpoint || cfg.endpoint || '';
    document.getElementById('cloudPublishableKey').value = settings.cloudPublishableKey || cfg.publishableKey || '';
  } catch (e) { /* 配置读取失败时保留空值 */ }

  await loadModels();
  refreshCoverSettingsUI();
}

function openSettings() { document.getElementById('settingsModal').classList.add('show'); }

// 设置锚点跳转
function scrollToSettingsSection(id) {
  const el = document.getElementById(id);
  if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function closeSettings() {
  document.getElementById('settingsModal').classList.remove('show');
  document.getElementById('testResult').className = 'test-result';
}
async function saveSettings() {
  settings = collectSettingsForm();
  await window.electronAPI.store.set('settings', settings);
  updateAIStatus();
  closeSettings();
  showToast('设置已保存');
}
async function testAIConnection() {
  const resultEl = document.getElementById('testResult');
  resultEl.className = 'test-result';
  resultEl.textContent = '正在测试当前通道...';
  resultEl.style.display = 'block';

  settings = collectSettingsForm();
  await window.electronAPI.store.set('settings', settings);

  const response = await window.electronAPI.ai.smart({
    messages: [
      { role: 'system', content: '你是助手，请简洁回答。' },
      { role: 'user', content: '请只回复"连接成功"三个字。' }
    ],
    temperature: 0.3
  });
  if (response.success) {
    resultEl.className = 'test-result success';
    const label = response.channel === 'custom' ? '自有 API Key' : '免密钥云服务';
    resultEl.textContent = '✓ ' + label + '连接成功！模型：' + (response.model || 'auto') + '，回复：' + response.content;
  } else {
    resultEl.className = 'test-result error';
    resultEl.textContent = '✗ 连接失败：' + response.error + (response.hint ? '\n' + response.hint : '');
  }
  updateAIStatus();
}
function updateAIStatus() {
  const dot = document.getElementById('aiStatusDot');
  const text = document.getElementById('aiStatusText');
  const channel = settings.aiChannel || 'cloud';
  if (channel === 'custom') {
    const ok = !!settings.aiApiKey;
    dot.classList.toggle('connected', ok);
    text.textContent = ok ? 'AI 自有 Key 就绪' : 'AI 待配置 Key';
  } else {
    dot.classList.add('connected');
    text.textContent = 'AI 云服务就绪';
  }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), 2000);
}

// ========== 提示词模板 ==========
// 保存常用的「受众 + 语气 + 篇幅 + 卖点」组合，生成时一键套用
let allTemplates = [];
let editingTemplateId = null;

// 内置模板：首次使用时自动写入，让用户开箱即用
const BUILTIN_TEMPLATES = [
  {
    id: 'tpl_builtin_office',
    name: '职场干货',
    desc: '面向打工人，讲方法讲效率，专业但不端着',
    audience: '25-35 岁职场人、想提升效率的上班族',
    tone: '专业干货',
    length: '适中',
    points: '省时间,可落地,有真实案例',
    builtin: true
  },
  {
    id: 'tpl_builtin_share',
    name: '种草分享',
    desc: '闺蜜口吻，重体验和感受，适合小红书',
    audience: '20-30 岁女性、喜欢被安利的新手',
    tone: '亲切闺蜜分享',
    length: '适中',
    points: '真实体验,性价比,好用细节',
    builtin: true
  },
  {
    id: 'tpl_builtin_pain',
    name: '痛点共鸣',
    desc: '先扎心再给方案，适合视频号/抖音',
    audience: '有明确痛点、正在找解决办法的人',
    tone: '扎心共鸣',
    length: '精简（尽量短）',
    points: '痛点场景,情绪共鸣,一个明确方法',
    builtin: true
  },
  {
    id: 'tpl_builtin_hard',
    name: '硬核测评',
    desc: '数据说话，适合 B站/公众号深度内容',
    audience: '爱较真、要看实测数据的理性用户',
    tone: '专业干货',
    length: '详细（充分展开）',
    points: '实测数据,对比优劣,适用边界',
    builtin: true
  }
];

function loadTemplates() {
  // 合并内置模板（内置的永远可用，用户可另存为自定义）
  allTemplates = BUILTIN_TEMPLATES.slice();
}

function renderTemplateBar() {
  const el = document.getElementById('templateBar');
  if (!el) return;

  if (!allTemplates.length) {
    el.innerHTML = '<span class="label-hint">还没有模板，点「存为模板」把当前参数存下来</span>';
    return;
  }

  el.innerHTML = allTemplates.map(t =>
    '<button class="tpl-chip' + (t.builtin ? ' builtin' : '') + '" data-tpl="' + t.id + '" title="' +
      escapeHtml(t.desc || '') + '">' + escapeHtml(t.name) + '</button>'
  ).join('') + '<button class="link-btn" id="tplManage">管理模板</button>';

  el.querySelectorAll('[data-tpl]').forEach(btn => {
    btn.addEventListener('click', () => applyTemplate(btn.dataset.tpl));
  });
  const manage = document.getElementById('tplManage');
  if (manage) manage.addEventListener('click', openTemplateManager);
}

// 套用模板到高级参数区
function applyTemplate(id) {
  const t = allTemplates.find(x => x.id === id);
  if (!t) return;

  document.getElementById('genAudience').value = t.audience || '';
  document.getElementById('genTone').value = t.tone || '';
  document.getElementById('genLength').value = t.length || '';
  document.getElementById('genPoints').value = t.points || '';

  // 自动展开高级参数区，让用户看到已套用
  const adv = document.getElementById('genAdvanced');
  if (adv && adv.style.display === 'none') {
    adv.style.display = 'block';
    const toggle = document.getElementById('toggleAdvanced');
    if (toggle) toggle.textContent = '⚙ 高级参数 ▴';
  }
  showToast('已套用模板「' + t.name + '」');
}

// 把当前参数存为模板
function saveCurrentAsTemplate() {
  const opts = readGenOptions();
  if (!opts.audience && !opts.tone && !opts.length && !opts.points) {
    showToast('当前没有可保存的参数，先填一下高级参数');
    return;
  }
  openTemplateEditor(null, opts);
}

function openTemplateEditor(id, preset) {
  editingTemplateId = id || null;
  const modal = document.getElementById('templateModal');
  const t = id ? allTemplates.find(x => x.id === id) : null;
  const src = t || preset || {};

  document.getElementById('templateModalTitle').textContent = t ? '编辑模板' : '保存为模板';
  document.getElementById('tplName').value = t ? t.name : '';
  document.getElementById('tplDesc').value = t ? (t.desc || '') : '';
  document.getElementById('tplAudience').value = src.audience || '';
  document.getElementById('tplTone').value = src.tone || '';
  document.getElementById('tplLength').value = src.length || '';
  document.getElementById('tplPoints').value = src.points || '';

  const delBtn = document.getElementById('deleteTemplateBtn');
  delBtn.style.display = (t && !t.builtin) ? 'block' : 'none';

  modal.classList.add('show');
  setTimeout(() => document.getElementById('tplName').focus(), 50);
}

function closeTemplateModal() {
  document.getElementById('templateModal').classList.remove('show');
  editingTemplateId = null;
}

function saveTemplate() {
  const name = document.getElementById('tplName').value.trim();
  if (!name) { showToast('请填写模板名称'); return; }

  const data = {
    name: name,
    desc: document.getElementById('tplDesc').value.trim(),
    audience: document.getElementById('tplAudience').value.trim(),
    tone: document.getElementById('tplTone').value,
    length: document.getElementById('tplLength').value,
    points: document.getElementById('tplPoints').value.trim()
  };

  if (editingTemplateId) {
    const t = allTemplates.find(x => x.id === editingTemplateId);
    if (t) Object.assign(t, data);
  } else {
    allTemplates.push(Object.assign({ id: genId(), builtin: false }, data));
  }

  saveTemplates();
  closeTemplateModal();
  renderTemplateBar();
  renderTemplateManager();
  showToast('模板已保存');
}

function deleteTemplate(id) {
  const t = allTemplates.find(x => x.id === id);
  if (!t) return;
  if (t.builtin) { showToast('内置模板不能删除'); return; }
  if (!confirm('确定删除模板「' + t.name + '」吗？')) return;
  allTemplates = allTemplates.filter(x => x.id !== id);
  saveTemplates();
  renderTemplateBar();
  renderTemplateManager();
  closeTemplateModal();
  showToast('已删除');
}

function saveTemplates() {
  // 只持久化自定义模板（内置的从代码加载）
  scheduleSave('templates', allTemplates.filter(t => !t.builtin));
}

function openTemplateManager() {
  document.getElementById('templateManagerModal').classList.add('show');
  renderTemplateManager();
}

function closeTemplateManager() {
  document.getElementById('templateManagerModal').classList.remove('show');
}

function renderTemplateManager() {
  const el = document.getElementById('templateManagerList');
  if (!el) return;

  if (!allTemplates.length) {
    el.innerHTML = '<div class="empty-state" style="padding:24px 0"><p>还没有模板</p></div>';
    return;
  }

  el.innerHTML = allTemplates.map(t => {
    const parts = [];
    if (t.audience) parts.push('受众：' + t.audience);
    if (t.tone) parts.push('语气：' + t.tone);
    if (t.length) parts.push('篇幅：' + t.length);
    if (t.points) parts.push('卖点：' + t.points);
    return '<div class="tpl-row" data-tpl-id="' + t.id + '">' +
        '<div class="tpl-row-main">' +
          '<div class="tpl-row-title">' + escapeHtml(t.name) +
            (t.builtin ? ' <span class="tpl-badge">内置</span>' : '') + '</div>' +
          '<div class="tpl-row-desc">' + escapeHtml(t.desc || '') + '</div>' +
          '<div class="tpl-row-params">' + escapeHtml(parts.join(' · ')) + '</div>' +
        '</div>' +
        '<div class="tpl-row-actions">' +
          '<button class="btn btn-sm btn-secondary" data-act="use">套用</button>' +
          '<button class="btn btn-sm btn-secondary" data-act="edit">' + (t.builtin ? '另存为' : '编辑') + '</button>' +
          (t.builtin ? '' : '<button class="btn btn-sm btn-secondary" data-act="del">删除</button>') +
        '</div>' +
      '</div>';
  }).join('');

  el.querySelectorAll('.tpl-row').forEach(row => {
    const id = row.dataset.tplId;
    const t = allTemplates.find(x => x.id === id);
    row.querySelector('[data-act="use"]').addEventListener('click', () => {
      closeTemplateManager();
      applyTemplate(id);
    });
    row.querySelector('[data-act="edit"]').addEventListener('click', () => {
      closeTemplateManager();
      // 内置模板点「另存为」时，预填它的参数但不带 id（新建）
      openTemplateEditor(t.builtin ? null : id, t.builtin ? t : null);
    });
    const del = row.querySelector('[data-act="del"]');
    if (del) del.addEventListener('click', () => deleteTemplate(id));
  });
}

function bindTemplates() {
  document.getElementById('saveAsTemplateBtn').addEventListener('click', saveCurrentAsTemplate);
  document.getElementById('closeTemplateModal').addEventListener('click', closeTemplateModal);
  document.getElementById('templateModal').addEventListener('click', e => {
    if (e.target.id === 'templateModal') closeTemplateModal();
  });
  document.getElementById('saveTemplateBtn').addEventListener('click', saveTemplate);
  document.getElementById('deleteTemplateBtn').addEventListener('click', () => {
    if (editingTemplateId) deleteTemplate(editingTemplateId);
  });

  document.getElementById('closeTemplateManager').addEventListener('click', closeTemplateManager);
  document.getElementById('templateManagerModal').addEventListener('click', e => {
    if (e.target.id === 'templateManagerModal') closeTemplateManager();
  });
  document.getElementById('newTemplateFromManager').addEventListener('click', () => {
    closeTemplateManager();
    openTemplateEditor(null, readGenOptions());
  });
}

// ========== 纯代码封面生成 v2 · 设计版式引擎 ==========
// 不依赖任何 API。9 种设计版式 × 10 套配色，程序化生成可直接发布的封面。
// 用法：标题里用 | 分隔可让后半段变成强调色，如「AI提效|准点下班」

const COVER_PALETTES = {
  impactRed:    { name:'冲击红',   bg:['#ff3b30','#b91c1c'], accent:'#ffd60a', text:'#ffffff', sub:'#ffe5e5', dark:false },
  impactYellow: { name:'亮黄黑',   bg:['#ffd60a','#ff9500'], accent:'#1c1c1e', text:'#1c1c1e', sub:'#3a3a3c', dark:true  },
  impactBlue:   { name:'电光蓝',   bg:['#0066ff','#00c6ff'], accent:'#ffd60a', text:'#ffffff', sub:'#e0f0ff', dark:false },
  cream:        { name:'奶油',     bg:['#fffaf0','#f5e6d3'], accent:'#d97706', text:'#2c1a0e', sub:'#7c5c3a', dark:true  },
  navy:         { name:'藏青金',   bg:['#0a1930','#1b3a5c'], accent:'#d4af37', text:'#ffffff', sub:'#c9d6e5', dark:false },
  sage:         { name:'鼠尾草',   bg:['#d8e6d8','#a8c5a8'], accent:'#2d5a3d', text:'#1a3320', sub:'#476b52', dark:true  },
  candy:        { name:'糖果粉',   bg:['#ff9ecd','#ff6b9d'], accent:'#ffd60a', text:'#ffffff', sub:'#ffe0f0', dark:false },
  mint:         { name:'薄荷绿',   bg:['#84f0d0','#4fd1c5'], accent:'#ff6b6b', text:'#0f3d33', sub:'#2d6b5d', dark:true  },
  indigo:       { name:'靛蓝',     bg:['#4f46e5','#7c3aed'], accent:'#a5b4fc', text:'#ffffff', sub:'#e0e7ff', dark:false },
  ink:          { name:'墨黑',     bg:['#111111','#333333'], accent:'#fbbf24', text:'#ffffff', sub:'#d1d5db', dark:false }
};

const COVER_LAYOUTS = {
  impact:   { name:'大色块',   group:'高冲击', desc:'撞色切割，视觉冲击强' },
  bars:     { name:'关键词条', group:'高冲击', desc:'每个词一条色块，节奏感强' },
  number:   { name:'数字主角', group:'高冲击', desc:'大数字抓眼球，适合清单' },
  card:     { name:'悬浮卡片', group:'精致',   desc:'白卡+投影，干净有质感' },
  frame:    { name:'杂志边框', group:'精致',   desc:'粗边框+角标，专业感' },
  magazine: { name:'杂志排版', group:'精致',   desc:'左对齐+细线，内容感强' },
  sticky:   { name:'便签纸',   group:'活泼',   desc:'纸张+胶带，生活感' },
  bubble:   { name:'气泡',     group:'活泼',   desc:'糖果气泡+粗描边' },
  minimal:  { name:'极简',     group:'备用',   desc:'渐变+文字，最稳妥' }
};

const COVER_TEXTURES = {
  none:     { name:'纯净' },
  dots:     { name:'圆点' },
  grid:     { name:'网格' },
  blobs:    { name:'色块' },
  waves:    { name:'波纹' },
  confetti: { name:'纸屑' }
};

const FONT = '"Microsoft YaHei", "PingFang SC", "Helvetica Neue", sans-serif';

function hexToRgba(hex, alpha) {
  const h = String(hex).replace('#','');
  const r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w/2, h/2);
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
  ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
  ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y);
  ctx.closePath();
}

// 渐变底
function fillGradient(ctx, w, h, colors) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, colors[0]); g.addColorStop(1, colors[1]);
  ctx.fillStyle = g; ctx.fillRect(0,0,w,h);
}

// 纹理
function paintTexture(ctx, w, h, p, tex) {
  ctx.save();
  if (tex === 'dots') {
    ctx.fillStyle = hexToRgba(p.accent, 0.28);
    const step = Math.round(w/16), r = Math.max(2, w*0.0035);
    for (let y=step/2; y<h; y+=step) for (let x=step/2; x<w; x+=step) {
      ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    }
  } else if (tex === 'grid') {
    ctx.strokeStyle = hexToRgba(p.accent, 0.22); ctx.lineWidth = Math.max(1,w*0.0012);
    const step = Math.round(w/12);
    for (let x=0;x<=w;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
    for (let y=0;y<=h;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  } else if (tex === 'blobs') {
    const bs = [[0.85,0.12,0.42,0.5],[0.12,0.88,0.48,0.4],[0.5,0.5,0.28,0.18]];
    bs.forEach(b=>{
      const x=w*b[0],y=h*b[1],r=w*b[2];
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,hexToRgba(p.accent,b[3])); g.addColorStop(1,hexToRgba(p.accent,0));
      ctx.fillStyle=g; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
    });
  } else if (tex === 'waves') {
    ctx.strokeStyle=hexToRgba(p.accent,0.28); ctx.lineWidth=Math.max(2,w*0.004);
    for(let i=0;i<7;i++){
      const by=h*(0.1+i*0.13);
      ctx.beginPath();
      for(let x=0;x<=w;x+=w/36){
        const y=by+Math.sin(x/w*Math.PI*2+i*0.7)*h*0.035;
        x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
  } else if (tex === 'confetti') {
    const cols=[p.accent,'#ffffff',p.text];
    for(let i=0;i<46;i++){
      // 确定性伪随机
      const a=Math.sin(i*12.9898)*43758.5453, b=Math.sin(i*78.233)*12345.6789;
      const rx=a-Math.floor(a), ry=b-Math.floor(b);
      const x=rx*w, y=ry*h, s=w*(0.008+(rx*0.012));
      ctx.save(); ctx.translate(x,y); ctx.rotate(ry*Math.PI);
      ctx.fillStyle=hexToRgba(cols[i%cols.length], 0.55);
      ctx.fillRect(-s/2,-s/2,s,s*0.4);
      ctx.restore();
    }
  }
  ctx.restore();
}

// 折行（沿用上版：英文整词 + 防孤字 + 行长平衡）
function wrapLines(ctx, text, fontSize, maxW, fontFamily) {
  ctx.font = '900 ' + fontSize + 'px ' + (fontFamily||FONT);
  function tokenize(s){ return s.match(/[A-Za-z0-9]+|[^A-Za-z0-9]/g) || []; }
  function layout(tokens, width){
    const lines=[]; let cur='';
    tokens.forEach(t=>{
      const test=cur+t;
      if(ctx.measureText(test).width>width && cur){ lines.push(cur); cur=(t===' ')?'':t; }
      else cur=test;
    });
    if(cur) lines.push(cur);
    return lines;
  }
  const out=[];
  String(text||'').split('\n').forEach(para=>{
    if(!para) return;
    let lines=layout(tokenize(para), maxW);
    if(lines.length>1 && lines[lines.length-1].length===1){
      const prev=tokenize(lines[lines.length-2]), last=tokenize(lines[lines.length-1]);
      if(prev.length>2){
        const cand=layout(prev.slice(0,-1).concat([prev[prev.length-1]]).concat(last), maxW);
        if(cand.length===2 && cand[1].length>=2) lines=cand;
      }
    }
    if(lines.length===2){
      const w0=ctx.measureText(lines[0]).width, w1=ctx.measureText(lines[1]).width;
      if(w1<w0*0.6){
        const t0=tokenize(lines[0]), t1=tokenize(lines[1]);
        let best=null;
        for(let k=1;k<t0.length;k++){
          const c=layout(t0.slice(0,t0.length-k).concat(t0.slice(t0.length-k)).concat(t1), maxW);
          if(c.length===2){
            const d=Math.abs(ctx.measureText(c[0]).width-ctx.measureText(c[1]).width);
            if(!best||d<best.d) best={l:c,d:d};
          }
        }
        if(best) lines=best.l;
      }
    }
    out.push(...lines);
  });
  return out;
}

// 智能字号：找到不孤字且行数合理的最合适字号
function fitTitle(ctx, text, maxW, maxSize, minSize) {
  let size=maxSize, lines=[];
  for(let s=maxSize;s>=minSize;s-=maxSize*0.025){
    const ls=wrapLines(ctx,text,s,maxW,FONT);
    const orphan=ls.length>1 && ls[ls.length-1].length<=1;
    const short=ls.length>1 && ls[ls.length-1].length<ls[0].length*0.3;
    if(!orphan && !short && ls.length<=4){ return {size:s,lines:ls}; }
    size=s; lines=ls;
  }
  return {size:size, lines:lines.length?lines:wrapLines(ctx,text,size,maxW,FONT)};
}

// 绘制多行文字，支持 | 强调（后半段用强调色）
function drawLines(ctx, lines, x, y, size, color, accent, align, lineH, shadow) {
  ctx.textAlign = align||'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 ' + size + 'px ' + FONT;
  if (shadow) { ctx.shadowColor='rgba(0,0,0,0.3)'; ctx.shadowBlur=size*0.15; ctx.shadowOffsetY=size*0.025; }
  const tx = x;
  lines.forEach((l,i)=>{
    const yy = y + i*(lineH||size*1.28);
    const parts = String(l).split('|');
    if (parts.length < 2) {
      ctx.fillStyle = color; ctx.fillText(l, tx, yy);
    } else {
      // 分段测量后整体居中/左对齐
      ctx.font = '900 ' + size + 'px ' + FONT;
      const gapChar = size * 0.06; // 分段之间的微间距，避免两段贴死
      const w0 = ctx.measureText(parts[0]).width;
      const w1 = ctx.measureText(parts.slice(1).join('|')).width;
      const total = w0 + w1 + gapChar;
      let cx = align==='left' ? tx : tx - total/2;
      ctx.textAlign='left';
      ctx.fillStyle=color; ctx.fillText(parts[0], cx, yy); cx += w0 + gapChar;
      ctx.fillStyle=accent; ctx.fillText(parts.slice(1).join('|'), cx, yy);
      ctx.textAlign = align||'center';
    }
  });
  ctx.shadowColor='transparent'; ctx.shadowBlur=0; ctx.shadowOffsetY=0;
}

// 角标
function drawBadge(ctx, w, h, p, text, x, y) {
  if (!text) return;
  ctx.font = '700 ' + Math.round(w*0.026) + 'px ' + FONT;
  const tw = ctx.measureText(text).width;
  const bh = w*0.052, bx = x!==undefined?x:w*0.055, by = y!==undefined?y:h*0.055;
  ctx.fillStyle = p.accent;
  roundRect(ctx, bx, by, tw+w*0.04, bh, bh/2); ctx.fill();
  ctx.fillStyle = p.dark ? '#111111' : '#111111';
  ctx.textAlign='left'; ctx.textBaseline='middle';
  ctx.fillText(text, bx+w*0.02, by+bh/2+1);
}

// ============ 9 种版式 ============

function layoutImpact(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  // 撞色斜切
  ctx.fillStyle=p.bg[1];
  ctx.beginPath(); ctx.moveTo(0,h*0.66); ctx.lineTo(w,h*0.40); ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.fill();
  ctx.strokeStyle=p.accent; ctx.lineWidth=w*0.014;
  ctx.beginPath(); ctx.moveTo(0,h*0.66); ctx.lineTo(w,h*0.40); ctx.stroke();
  // 顶部装饰条
  ctx.fillStyle=p.accent; ctx.fillRect(w*0.08,h*0.09,w*0.16,w*0.012);
  drawBadge(ctx,w,h,p,o.badge);
  const fit=fitTitle(ctx,o.title,w*0.82,w*0.15,w*0.07);
  drawLines(ctx,fit.lines,w/2,h*0.53+(fit.lines.length-1)*fit.size*0.05,fit.size,p.text,p.accent,'center',fit.size*1.24,true);
  if(o.subtitle){
    ctx.font='700 '+Math.round(w*0.038)+'px '+FONT;
    ctx.fillStyle=p.sub; ctx.textAlign='center';
    ctx.fillText(o.subtitle, w/2, h*0.82);
  }
}

function layoutBars(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  paintTexture(ctx,w,h,p,o.texture);
  const words=String(o.title).split(/[，,。！!？?|、\s]+/).filter(Boolean).slice(0,5);
  if(!words.length) words.push(o.title||'标题');
  const barH=Math.min(h*0.13,w*0.16), gap=barH*0.16;
  const total=words.length*barH+(words.length-1)*gap;
  const sy=(h-total)/2;
  words.forEach((word,i)=>{
    const y=sy+i*(barH+gap);
    ctx.font='900 '+Math.round(barH*0.58)+'px '+FONT;
    const tw=ctx.measureText(word).width;
    const bw=Math.min(w*0.84,tw+w*0.10);
    const bx=(w-bw)/2 + (i%2===0?-w*0.025:w*0.025);
    ctx.fillStyle=i%2===0?p.text:p.accent;
    roundRect(ctx,bx,y,bw,barH,barH*0.2); ctx.fill();
    ctx.fillStyle=i%2===0?(p.dark?'#111111':p.bg[0]):'#111111';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='900 '+Math.round(barH*0.58)+'px '+FONT;
    ctx.fillText(word,bx+bw/2,y+barH/2+1);
  });
  if(o.subtitle){
    ctx.font='600 '+Math.round(w*0.035)+'px '+FONT;
    ctx.fillStyle=p.dark?'rgba(0,0,0,0.55)':'rgba(255,255,255,0.8)';
    ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,h*0.90);
  }
  drawBadge(ctx,w,h,p,o.badge);
}

function layoutNumber(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  paintTexture(ctx,w,h,p,'dots');
  // 提取数字
  const m=String(o.title).match(/[0-9]+/);
  const num=(o.badge&&/[0-9]/.test(o.badge))?o.badge:(m?m[0]:'01');
  // 大数字
  ctx.font='900 '+Math.round(w*0.42)+'px '+FONT;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=p.accent;
  ctx.globalAlpha=0.92;
  ctx.fillText(num,w/2,h*0.40);
  ctx.globalAlpha=1;
  // 数字下划线
  ctx.fillStyle=p.accent;ctx.fillRect(w*0.28,h*0.55,w*0.44,w*0.008);
  // 去掉数字后，若剩余以量词开头（个/款/招/条/种/步/件），一并去掉，避免「个方法…」这种残缺
  let rest = String(o.title).replace(/[0-9]+/g, '').trim();
  rest = rest.replace(/^[个款招条种步件套项]/, '').trim();
  if (!rest) rest = o.title;
  const fit=fitTitle(ctx,rest,w*0.80,w*0.105,w*0.06);
  drawLines(ctx,fit.lines,w/2,h*0.73,fit.size,p.text,p.accent,'center',fit.size*1.25,false);
  if(o.subtitle){
    ctx.font='600 '+Math.round(w*0.036)+'px '+FONT;
    ctx.fillStyle=p.sub;ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,h*0.88);
  }
}

function layoutCard(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  paintTexture(ctx,w,h,p,'blobs');
  const inset=w*0.08, cw=w-inset*2, ch=h*0.50, cy=(h-ch)/2;
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,0.32)';ctx.shadowBlur=w*0.07;ctx.shadowOffsetY=w*0.025;
  ctx.fillStyle='#ffffff';roundRect(ctx,inset,cy,cw,ch,w*0.045);ctx.fill();
  ctx.restore();
  // 顶部色条
  ctx.fillStyle=p.accent;
  roundRect(ctx,inset,cy,cw,w*0.016,w*0.008);ctx.fill();
  // 小标签
  ctx.font='700 '+Math.round(w*0.028)+'px '+FONT;
  ctx.fillStyle=p.accent;ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillText((o.badge||'TIPS').toUpperCase(),inset+w*0.06,cy+w*0.075);
  const fit=fitTitle(ctx,o.title,cw*0.86,cw*0.12,cw*0.065);
  drawLines(ctx,fit.lines,inset+cw/2,cy+ch*0.52,fit.size,'#1a1a1a',p.accent,'center',fit.size*1.24,false);
  if(o.subtitle){
    ctx.font='600 '+Math.round(w*0.034)+'px '+FONT;
    ctx.fillStyle='#6b7280';ctx.textAlign='center';ctx.fillText(o.subtitle,inset+cw/2,cy+ch*0.83);
  }
}

function layoutFrame(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  paintTexture(ctx,w,h,p,o.texture);
  const m=w*0.055,t=w*0.014;
  ctx.strokeStyle=p.accent;ctx.lineWidth=t;
  roundRect(ctx,m,m,w-2*m,h-2*m,w*0.02);ctx.stroke();
  // 四角装饰
  const L=w*0.075;
  ctx.lineWidth=w*0.006;
  [[m,m,1,1],[w-m,m,-1,1],[m,h-m,1,-1],[w-m,h-m,-1,-1]].forEach(c=>{
    ctx.beginPath();ctx.moveTo(c[0]+c[2]*L,c[1]);ctx.lineTo(c[0],c[1]);ctx.lineTo(c[0],c[1]+c[3]*L);ctx.stroke();
  });
  drawBadge(ctx,w,h,p,o.badge,w*0.10,h*0.10);
  const fit=fitTitle(ctx,o.title,w*0.72,w*0.13,w*0.065);
  drawLines(ctx,fit.lines,w/2,h*0.52,fit.size,p.text,p.accent,'center',fit.size*1.25,true);
  if(o.subtitle){
    // 副标题带横线
    ctx.font='600 '+Math.round(w*0.036)+'px '+FONT;
    const tw=ctx.measureText(o.subtitle).width;
    ctx.fillStyle=p.accent;ctx.fillRect(w/2-tw/2-w*0.04,h*0.79,tw+w*0.08,w*0.004);
    ctx.fillStyle=p.sub;ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,h*0.845);
  }
}

function layoutMagazine(ctx,w,h,p,o) {
  ctx.fillStyle=p.dark?'#faf9f7':'#111111';ctx.fillRect(0,0,w,h);
  const ink=p.dark?'#1a1a1a':'#ffffff';
  const mute=p.dark?'#6b7280':'#9ca3af';
  // 顶部细线 + 标签
  ctx.fillStyle=p.accent;ctx.fillRect(w*0.08,h*0.10,w*0.84,w*0.005);
  ctx.font='700 '+Math.round(w*0.026)+'px '+FONT;
  ctx.fillStyle=ink;ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillText(o.badge||'FEATURE',w*0.08,h*0.075);
  // 左对齐大标题
  const fit=fitTitle(ctx,o.title,w*0.84,w*0.135,w*0.065);
  drawLines(ctx,fit.lines,w*0.08,h*0.40,fit.size,ink,p.accent,'left',fit.size*1.2,false);
  // 分隔线
  const lineY=h*0.70;
  ctx.fillStyle=ink;ctx.fillRect(w*0.08,lineY,w*0.20,w*0.006);
  // 副标题
  if(o.subtitle){
    ctx.font='500 '+Math.round(w*0.038)+'px '+FONT;
    ctx.fillStyle=mute;ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText(o.subtitle,w*0.08,h*0.78);
  }
  // 底部信息条
  ctx.fillStyle=p.accent;ctx.fillRect(w*0.08,h*0.89,w*0.84,w*0.006);
}

function layoutSticky(ctx,w,h,p,o) {
  ctx.fillStyle=p.bg[0];ctx.fillRect(0,0,w,h);
  // 底纹
  ctx.strokeStyle=hexToRgba('#000000',0.06);ctx.lineWidth=1;
  for(let y=0;y<h;y+=Math.round(w*0.045)){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  // 便签
  const sw=w*0.78,sh=h*0.58,sx=(w-sw)/2,sy=(h-sh)/2;
  ctx.save();ctx.translate(w/2,h/2);ctx.rotate(-0.018);ctx.translate(-w/2,-h/2);
  ctx.shadowColor='rgba(0,0,0,0.25)';ctx.shadowBlur=w*0.05;ctx.shadowOffsetY=w*0.018;
  ctx.fillStyle='#fffdf5';ctx.fillRect(sx,sy,sw,sh);ctx.restore();
  // 胶带
  ctx.fillStyle='rgba(255,215,120,0.75)';
  ctx.save();ctx.translate(w/2,sy+w*0.01);ctx.rotate(-0.03);ctx.fillRect(-w*0.09,-w*0.025,w*0.18,w*0.05);ctx.restore();
  // 文字
  const fit=fitTitle(ctx,o.title,sw*0.84,sw*0.115,sw*0.06);
  drawLines(ctx,fit.lines,w/2,sy+sh*0.52,fit.size,'#2c1a0e',p.accent,'center',fit.size*1.25,false);
  if(o.subtitle){
    ctx.font='600 '+Math.round(w*0.034)+'px '+FONT;
    ctx.fillStyle='#8a7355';ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,sy+sh*0.82);
  }
  // 手绘下划线
  ctx.strokeStyle=p.accent;ctx.lineWidth=w*0.006;
  ctx.beginPath();ctx.moveTo(w*0.28,sy+sh*0.60);ctx.quadraticCurveTo(w/2,sy+sh*0.63,w*0.72,sy+sh*0.59);ctx.stroke();
}

function layoutBubble(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  // 确定性气泡
  const cols=[p.accent,'#ffffff',p.text];
  for(let i=0;i<13;i++){
    const a=Math.sin(i*45.7)*9876.5, b=Math.sin(i*13.3)*4321.9;
    const rx=a-Math.floor(a), ry=b-Math.floor(b);
    const r=w*(0.05+rx*0.10);
    ctx.fillStyle=hexToRgba(cols[i%3],0.20);
    ctx.beginPath();ctx.arc(rx*w,ry*h,r,0,Math.PI*2);ctx.fill();
  }
  // 主气泡：粗描边白底
  const bw=w*0.84,bh=h*0.44,bx=(w-bw)/2,by=(h-bh)/2;
  ctx.save();
  ctx.shadowColor='rgba(0,0,0,0.18)';ctx.shadowBlur=w*0.04;
  ctx.fillStyle='#ffffff';roundRect(ctx,bx,by,bw,bh,w*0.07);ctx.fill();
  ctx.restore();
  ctx.strokeStyle=p.text;ctx.lineWidth=w*0.012;
  roundRect(ctx,bx,by,bw,bh,w*0.07);ctx.stroke();
  const fit=fitTitle(ctx,o.title,bw*0.84,bw*0.13,bw*0.065);
  drawLines(ctx,fit.lines,w/2,by+bh*0.55,fit.size,p.text,p.accent,'center',fit.size*1.22,false);
  if(o.subtitle){
    // 副标题放在标题最后一行下方，且不超过卡片底部
    const lineH = fit.size*1.22;
    const lastBaseline = by+bh*0.55 + (fit.lines.length-1)*lineH;
    let subY = Math.min(lastBaseline + fit.size*0.95, by+bh*0.90);
    // 若标题已经占满，副标题放到卡片外下方
    if (subY > by+bh*0.86) subY = by+bh+Math.round(w*0.045);
    ctx.font='600 '+Math.round(w*0.034)+'px '+FONT;
    ctx.fillStyle='#6b7280';ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,subY);
  }
  drawBadge(ctx,w,h,p,o.badge,w*0.08,h*0.08);
}

function layoutMinimal(ctx,w,h,p,o) {
  fillGradient(ctx,w,h,p.bg);
  paintTexture(ctx,w,h,p,o.texture);
  drawBadge(ctx,w,h,p,o.badge);
  const fit=fitTitle(ctx,o.title,w*0.80,w*0.145,w*0.065);
  drawLines(ctx,fit.lines,w/2,h*0.52,fit.size,p.text,p.accent,'center',fit.size*1.28,true);
  if(o.subtitle){
    const lineH = fit.size*1.28;
    const lastBaseline = h*0.52 + (fit.lines.length-1)*lineH;
    let subY = Math.min(lastBaseline + fit.size*1.0, h*0.90);
    ctx.font='600 '+Math.round(w*0.038)+'px '+FONT;
    ctx.fillStyle=p.sub;ctx.textAlign='center';ctx.fillText(o.subtitle,w/2,subY);
  }
}

const LAYOUT_FN = {
  impact:layoutImpact, bars:layoutBars, number:layoutNumber, card:layoutCard,
  frame:layoutFrame, magazine:layoutMagazine, sticky:layoutSticky,
  bubble:layoutBubble, minimal:layoutMinimal
};

// 主入口
function composeCoverCode() {
  const spec = COVER_SPECS[coverState.platform] || COVER_SPECS.xiaohongshu;
  const canvas = document.getElementById('coverCanvas');
  canvas.width = spec.w; canvas.height = spec.h;
  const ctx = canvas.getContext('2d');
  const w=spec.w, h=spec.h;

  const p = COVER_PALETTES[coverState.palette] || COVER_PALETTES.impactRed;
  const layout = coverState.layout || 'impact';
  const fn = LAYOUT_FN[layout] || layoutImpact;

  const opts = {
    title: coverState.title || '',
    subtitle: coverState.subtitle || '',
    badge: coverState.badgeText || '',
    texture: coverState.texture || 'none'
  };

  // 清画布
  ctx.clearRect(0,0,w,h);
  fn(ctx,w,h,p,opts);
}

// 一键换配色
function shufflePalette() {
  const ids = Object.keys(COVER_PALETTES).filter(k=>k!==coverState.palette);
  coverState.palette = ids[Math.floor(Math.random()*ids.length)];
  const sel = document.getElementById('coverPalette');
  if (sel) sel.value = coverState.palette;
  composeCoverCode();
}

// ========== 封面生成 ==========
// 思路：AI 只生成「背景图」，文字由 Canvas 本地合成 —— 保证标题准确、可控、可改
let coverState = {
  platform: 'xiaohongshu',
  style: 'clean',
  title: '',
  subtitle: '',
  bgImage: null,      // Image 对象
  titleSize: 1,       // 字号倍率
  position: 'center', // center | top | bottom
  textColor: '#ffffff',
  overlay: 0.35,      // 遮罩浓度，让文字更清晰
  // 纯代码模式专用
  palette: 'impactRed', // 配色方案
  layout: 'impact',   // 版式
  texture: 'dots',    // 背景纹理
  showBadge: false,   // 是否显示角标
  badgeText: ''
};

const COVER_SPECS = {
  douyin:      { w: 1080, h: 1920, label: '抖音 9:16' },
  xiaohongshu: { w: 1080, h: 1440, label: '小红书 3:4' },
  shipinhao:   { w: 1080, h: 1920, label: '视频号 9:16' },
  bilibili:    { w: 1920, h: 1080, label: 'B站 16:9' },
  wechat:      { w: 1200, h: 510,  label: '公众号 2.35:1' }
};

const COVER_STYLE_LIST = [
  { id: 'clean', name: '简约留白' },
  { id: 'bold', name: '大字冲击' },
  { id: 'warm', name: '温暖生活' },
  { id: 'tech', name: '科技感' },
  { id: 'fresh', name: '清新自然' },
  { id: 'dark', name: '暗调高级' }
];

// 按平台给默认标题（从内容里取最合适的字段）
function defaultCoverTitle(item, platform) {
  const d = item?.data || {};
  let picked = '';
  if (platform === 'xiaohongshu') picked = d.title20;
  else if (platform === 'douyin') picked = d.cover || d.hook;
  else if (platform === 'shipinhao') picked = d.quote || d.hook;
  else if (platform === 'bilibili') picked = d.title;
  else if (platform === 'wechat') picked = d.title;
  // 平台字段没内容时，兜底到内容自身的标题
  return picked || item?.title || '';
}

// 切换背景来源时，显示对应的选项组
function updateCoverSourceUI() {
  const src = (document.getElementById('coverBgSource') || {}).value || 'code';
  const codeBox = document.getElementById('coverCodeOptions');
  const aiBox = document.getElementById('coverAiOptions');
  if (codeBox) codeBox.style.display = src === 'code' ? '' : 'none';
  if (aiBox) aiBox.style.display = src === 'code' ? 'none' : '';

  if (src === 'code') {
    // 纯代码模式：清掉背景图，用程序化绘制
    coverState.bgImage = null;
    renderCoverPreview();
  } else if (src === 'ai') {
    // AI 模式：先清空，等用户点生成
    coverState.bgImage = null;
    renderCoverPreview();
  }
}

function openCoverPanel(item) {
  const platform = item?.platform || currentPlatform;
  coverState.platform = platform;
  coverState.title = defaultCoverTitle(item, platform).slice(0, 30);
  coverState.subtitle = '';
  coverState.bgImage = null;

  const modal = document.getElementById('coverModal');
  if (!modal) return;
  modal.classList.add('show');

  // 平台选择
  const platSel = document.getElementById('coverPlatform');
  platSel.innerHTML = PLATFORM_IDS.map(p =>
    '<option value="' + p + '">' + PLATFORMS[p].icon + ' ' + PLATFORMS[p].name + ' · ' + COVER_SPECS[p].label + '</option>'
  ).join('');
  platSel.value = platform;

  // 风格选择（AI 模式用）
  document.getElementById('coverStyle').innerHTML = COVER_STYLE_LIST.map(s =>
    '<option value="' + s.id + '">' + s.name + '</option>'
  ).join('');

  // 纯代码模式选项
  const palSel = document.getElementById('coverPalette');
  palSel.innerHTML = Object.keys(COVER_PALETTES).map(k =>
    '<option value="' + k + '">' + COVER_PALETTES[k].name + '</option>'
  ).join('');
  palSel.value = coverState.palette || 'impactRed';

  const laySel = document.getElementById('coverLayout');
  laySel.innerHTML = Object.keys(COVER_LAYOUTS).map(k => {
    const L = COVER_LAYOUTS[k];
    return '<option value="' + k + '">[' + L.group + '] ' + L.name + ' — ' + L.desc + '</option>';
  }).join('');
  laySel.value = coverState.layout || 'impact';

  const texSel = document.getElementById('coverTexture');
  texSel.innerHTML = Object.keys(COVER_TEXTURES).map(k =>
    '<option value="' + k + '">' + COVER_TEXTURES[k].name + '</option>'
  ).join('');
  texSel.value = coverState.texture || 'blobs';

  document.getElementById('coverBgSource').value = 'code';
  const badgeEl = document.getElementById('coverBadge');
  if (badgeEl) badgeEl.value = coverState.badgeText || '';
  const layoutTip = document.getElementById('coverLayoutTip');
  if (layoutTip) layoutTip.textContent = COVER_LAYOUTS[coverState.layout]?.desc || '';
  updateCoverSourceUI();

  document.getElementById('coverTitle').value = coverState.title;
  document.getElementById('coverSubtitle').value = '';
  document.getElementById('coverStatus').textContent = '';

  renderCoverPreview();
}

function closeCoverPanel() {
  document.getElementById('coverModal').classList.remove('show');
}

function readCoverForm() {
  coverState.platform = document.getElementById('coverPlatform').value;
  coverState.style = document.getElementById('coverStyle').value;
  coverState.title = document.getElementById('coverTitle').value;
  coverState.subtitle = document.getElementById('coverSubtitle').value;
  coverState.position = document.getElementById('coverPosition').value;
  coverState.textColor = document.getElementById('coverTextColor').value;
  coverState.titleSize = Number(document.getElementById('coverSize').value) || 1;
  coverState.overlay = Number(document.getElementById('coverOverlay').value) || 0;
  const pal = document.getElementById('coverPalette');
  if (pal) coverState.palette = pal.value;
  const lay = document.getElementById('coverLayout');
  if (lay) coverState.layout = lay.value;
  const tex = document.getElementById('coverTexture');
  if (tex) coverState.texture = tex.value;
  const badge = document.getElementById('coverBadge');
  if (badge) coverState.badgeText = badge.value.trim();
}

// Canvas 合成：背景图 + 遮罩 + 标题 + 副标题
function composeCover() {
  const spec = COVER_SPECS[coverState.platform] || COVER_SPECS.xiaohongshu;
  const canvas = document.getElementById('coverCanvas');
  canvas.width = spec.w;
  canvas.height = spec.h;
  const ctx = canvas.getContext('2d');

  // 1. 背景
  if (coverState.bgImage) {
    // 等比裁切铺满
    const img = coverState.bgImage;
    const scale = Math.max(spec.w / img.width, spec.h / img.height);
    const dw = img.width * scale, dh = img.height * scale;
    ctx.drawImage(img, (spec.w - dw) / 2, (spec.h - dh) / 2, dw, dh);
  } else {
    // 无背景图时用渐变占位
    const g = ctx.createLinearGradient(0, 0, spec.w, spec.h);
    g.addColorStop(0, '#e0e7ff');
    g.addColorStop(1, '#fce7f3');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, spec.w, spec.h);
    ctx.fillStyle = '#94a3b8';
    ctx.font = Math.round(spec.w * 0.035) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('点击「生成背景图」或上传图片', spec.w / 2, spec.h / 2);
  }

  // 2. 遮罩
  if (coverState.overlay > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + coverState.overlay + ')';
    ctx.fillRect(0, 0, spec.w, spec.h);
  }

  // 3. 文字
  const title = (coverState.title || '').trim();
  const subtitle = (coverState.subtitle || '').trim();
  if (!title && !subtitle) return;

  const baseSize = spec.w * 0.09 * coverState.titleSize;
  const maxWidth = spec.w * 0.82;

  // 按宽度折行
  function wrapText(text, fontSize, maxW) {
    ctx.font = '900 ' + fontSize + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    const lines = [];
    let line = '';
    for (const ch of text) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  let titleLines = title ? wrapText(title, baseSize, maxWidth) : [];
  // 行数太多就缩小字号
  let fontSize = baseSize;
  while (titleLines.length > 4 && fontSize > baseSize * 0.5) {
    fontSize *= 0.9;
    titleLines = wrapText(title, fontSize, maxWidth);
  }

  const lineH = fontSize * 1.32;
  const subSize = fontSize * 0.42;
  const subLines = subtitle ? wrapText(subtitle, subSize, maxWidth) : [];
  const blockH = titleLines.length * lineH + (subLines.length ? subSize * 1.6 + subLines.length * subSize * 1.4 : 0);

  let startY;
  if (coverState.position === 'top') startY = spec.h * 0.12 + fontSize;
  else if (coverState.position === 'bottom') startY = spec.h * 0.88 - blockH + fontSize;
  else startY = (spec.h - blockH) / 2 + fontSize;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // 文字描边，保证任何背景都清晰
  ctx.lineJoin = 'round';
  ctx.strokeStyle = coverState.textColor === '#ffffff' ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.6)';
  ctx.lineWidth = Math.max(2, fontSize * 0.06);

  ctx.fillStyle = coverState.textColor;
  ctx.font = '900 ' + fontSize + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
  titleLines.forEach((l, i) => {
    const y = startY + i * lineH;
    ctx.strokeText(l, spec.w / 2, y);
    ctx.fillText(l, spec.w / 2, y);
  });

  if (subLines.length) {
    const subStart = startY + titleLines.length * lineH + subSize * 0.6;
    ctx.font = '600 ' + subSize + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.lineWidth = Math.max(1, subSize * 0.08);
    subLines.forEach((l, i) => {
      const y = subStart + i * subSize * 1.4;
      ctx.strokeText(l, spec.w / 2, y);
      ctx.fillText(l, spec.w / 2, y);
    });
  }
}

// 根据当前背景来源决定渲染方式
function renderCoverCanvas() {
  if (coverState.bgImage) {
    composeCover();      // 有背景图 → 图片 + 文字
  } else {
    composeCoverCode();  // 无背景图 → 纯代码生成
  }
}

function renderCoverPreview() {
  readCoverForm();
  renderCoverCanvas();
}

async function generateCoverBg() {
  const status = document.getElementById('coverStatus');
  status.textContent = '正在生成背景图…';
  status.className = 'cover-status loading';

  const btn = document.getElementById('genCoverBtn');
  btn.disabled = true;

  const res = await window.electronAPI.cover.generate({
    platform: coverState.platform,
    style: coverState.style,
    subject: coverState.title
  });

  btn.disabled = false;

  if (!res.success) {
    status.className = 'cover-status error';
    if (res.needConfig) {
      status.innerHTML = '✗ ' + escapeHtml(res.error) +
        ' <button class="link-btn" id="coverOpenSettings">去设置</button>';
      const btn2 = document.getElementById('coverOpenSettings');
      if (btn2) btn2.addEventListener('click', () => { closeCoverPanel(); openSettings(); });
    } else {
      status.textContent = '✗ ' + res.error;
    }
    return;
  }

  const img = new Image();
  img.onload = () => {
    coverState.bgImage = img;
    const srcSel = document.getElementById('coverBgSource');
    if (srcSel) srcSel.value = 'ai';
    composeCover();
    status.textContent = '✓ 背景图已生成，可继续调整文字';
    status.className = 'cover-status success';
  };
  img.onerror = () => {
    status.textContent = '✗ 图片加载失败';
    status.className = 'cover-status error';
  };
  img.src = res.image;
}

function uploadCoverBg() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        coverState.bgImage = img;
        const srcSel = document.getElementById('coverBgSource');
        if (srcSel) srcSel.value = 'upload';
        composeCover();
        document.getElementById('coverStatus').textContent = '✓ 已使用本地图片';
        document.getElementById('coverStatus').className = 'cover-status success';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

async function saveCover() {
  const canvas = document.getElementById('coverCanvas');
  const dataUrl = canvas.toDataURL('image/png');
  const spec = COVER_SPECS[coverState.platform];
  const name = (coverState.title || '封面').replace(/[\\/:*?"<>|]/g, '_').slice(0, 20);

  const res = await window.electronAPI.cover.save({
    dataUrl: dataUrl,
    defaultName: name + '-' + coverState.platform + '-' + spec.w + 'x' + spec.h + '.png'
  });

  const status = document.getElementById('coverStatus');
  if (res.success) {
    status.textContent = '✓ 已保存到 ' + res.path;
    status.className = 'cover-status success';
    showToast('封面已保存');
  } else if (!res.canceled) {
    status.textContent = '✗ 保存失败：' + res.error;
    status.className = 'cover-status error';
  }
}

// 复制封面到剪贴板
async function copyCover() {
  const canvas = document.getElementById('coverCanvas');
  canvas.toBlob(async blob => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('封面已复制到剪贴板');
    } catch (e) {
      showToast('复制失败，请用「保存图片」');
    }
  }, 'image/png');
}

function bindCoverPanel() {
  const modal = document.getElementById('coverModal');
  if (!modal) return;

  document.getElementById('closeCover').addEventListener('click', closeCoverPanel);
  modal.addEventListener('click', e => { if (e.target.id === 'coverModal') closeCoverPanel(); });

  document.getElementById('genCoverBtn').addEventListener('click', generateCoverBg);
  document.getElementById('uploadCoverBtn').addEventListener('click', uploadCoverBg);
  document.getElementById('coverBgSource').addEventListener('change', updateCoverSourceUI);
  document.getElementById('shufflePaletteBtn').addEventListener('click', shufflePalette);
  ['coverPalette', 'coverLayout', 'coverTexture'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.addEventListener('change', () => {
      if (id === 'coverLayout') {
        const tip = document.getElementById('coverLayoutTip');
        if (tip) tip.textContent = COVER_LAYOUTS[el.value]?.desc || '';
      }
      renderCoverPreview();
    }); }
  });
  document.getElementById('saveCoverBtn').addEventListener('click', saveCover);
  document.getElementById('copyCoverBtn').addEventListener('click', copyCover);

  // 任何参数变化都重绘
  ['coverTitle', 'coverSubtitle', 'coverPosition', 'coverTextColor'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderCoverPreview);
  });
  ['coverPlatform', 'coverStyle', 'coverSize', 'coverOverlay'].forEach(id => {
    document.getElementById(id).addEventListener('change', renderCoverPreview);
    document.getElementById(id).addEventListener('input', renderCoverPreview);
  });
}

// ========== 一键生成 ==========
const EXAMPLES = {
  'ai-office': '这是一套 AI 办公提效课，教职场人用 AI 处理日常工作。适合不想加班的办公族、想提升效率的职场新人。三个卖点：① 写周报、会议纪要 10 秒搞定；② 不会 excel 函数也能用自然语言做表格；③ 不用学复杂提示词，照着模板复制就能用。使用场景：写周报、整理会议、做数据分析。真实案例：有学员原来每天加班 2 小时写文档，学完后准点下班。',
  'ai-prompt': '这是一份 AI 提示词包，帮不会写指令的人直接复制使用。适合自媒体新手、办公族、副业尝试者。卖点是省时间、不用学提示词、直接套用。场景是写文案、做分析、整理资料。案例：有人用来写小红书笔记，整理效率明显提高。'
};

const DEMO_CONTENT = {
  douyin: {
    hook: '你还在加班整理会议纪要吗？其实 AI 10 秒就能搞定。',
    script: '【0-3秒·钩子】你还在熬夜写周报？其实 AI 10 秒就能搞定。\n【3-20秒·卖点1】把零散的想法丢给 AI，它自动帮你理成有条理的文档。\n【20-40秒·卖点2】会议录音转文字，重点自动提炼。\n【40-60秒·结尾】工具我放评论区了，先点赞收藏。',
    bgm: '快节奏卡点音乐', cover: 'AI 10秒搞定周报（大字）',
    cta: '先点赞，评论区扣「想要」', tags: '#AI工具 #办公提效 #打工人'
  },
  xiaohongshu: {
    title20: '谁懂啊！AI 让我每天准点下班了 😭',
    body: '✨以前我最怕周一，一堆周报会议纪要等着写。\n💡直到我把这几个 AI 用法摸透，现在每天 6 点准时走人：\n📝【写周报】随手记几句丢给 AI，结构化周报就出来了。\n🎙【会议纪要】录音转文字 + 自动提炼重点。\n⭐️先收藏！哪天加班崩溃时翻出来看看～',
    cover: '3:4 干净背景 + 大字标题', save: '结尾引导收藏关注',
    tags: '#职场效率 #AI工具 #打工人必备'
  },
  shipinhao: {
    hook: '你有没有发现，越努力加班的人，越容易被工作淹没？',
    script: '真正拉开差距的，不是谁更能熬，而是谁更会用工具。把重复的工作交给 AI，写周报、整纪要、做表格，几分钟搞定。省下来的时间，用来学习、用来思考。',
    quote: '拉开差距的不是努力，是会用一个好工具',
    cta: '发给那个总在加班的朋友', tags: '#AI提效 #职场干货 #成长'
  },
  bilibili: {
    title: 'AI 真能提效？我实测了 3 个办公场景，结果出乎意料',
    intro: '如果你每天都在为写周报、整纪要、做表格发愁，这条视频可能会改变你的工作方式。',
    storyboard: '【00:30 场景一·写周报】屏幕录制，输入零散记录，AI 整理成结构化周报，省 20 分钟。\n【02:00 场景二·会议纪要】录音转文字+重点高亮，注意核对专有名词。\n【04:00 场景三·数据表格】自然语言生成 Excel 公式，限定范围准确率更高。',
    chapters: '00:00 开场 / 00:30 写周报 / 02:00 会议纪要 / 04:00 数据表格',
    cover: '16:9 另做带标题字版本', cta: '一键三连'
  },
  wechat: {
    title: '我用 AI 把每天的工作时间缩短了 2 小时，方法都在这里',
    story: '上周五晚上 9 点，我同事还在改第 8 版周报。那一刻我意识到，我们不是不够努力，而是把太多时间花在了本可自动完成的事上。',
    body: '【一、被重复工作吃掉的时间】职场人平均每天 40% 时间花在重复文档上。\n金句：忙碌不等于高效。\n【二、AI 不是替代你】把周报、纪要、表格交给 AI，把时间花在需要思考的事上。\n【三、从会用到用好】专有名词要核对，数据范围要限定，把 AI 当成需要把关的助手。',
    action: '①挑一件最烦的重复工作 ②用 AI 做一遍 ③对比省下的时间',
    cta: '点个「在看」，让更多人准时下班'
  }
};

function bindModals() {
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettings').addEventListener('click', closeSettings);
  document.getElementById('settingsModal').addEventListener('click', e => {
    if (e.target.id === 'settingsModal') closeSettings();
  });
  document.getElementById('saveSettingsBtn').addEventListener('click', saveSettings);
  document.getElementById('testAiBtn').addEventListener('click', testAIConnection);
  document.querySelectorAll('input[name="aiChannel"]').forEach(radio => {
    radio.addEventListener('change', switchAIChannel);
  });
  document.querySelectorAll('input[name="coverMode"]').forEach(radio => {
    radio.addEventListener('change', switchCoverMode);
  });
  document.querySelectorAll('.settings-nav-item').forEach(btn => {
    btn.addEventListener('click', () => scrollToSettingsSection(btn.dataset.goto));
  });
  document.getElementById('aiProvider').addEventListener('change', e => {
    const presets = {
      deepseek: { url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
      qwen: { url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
      openai: { url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      custom: { url: '', model: '' }
    };
    const p = presets[e.target.value];
    if (p) {
      document.getElementById('aiBaseUrl').value = p.url;
      document.getElementById('aiModel').value = p.model;
    }
  });

  document.getElementById('addContentBtn').addEventListener('click', () => openContentModal());
  document.getElementById('closeContentModal').addEventListener('click', closeContentModal);
  document.getElementById('contentModal').addEventListener('click', e => {
    if (e.target.id === 'contentModal') closeContentModal();
  });
  document.getElementById('saveContentBtn').addEventListener('click', saveContent);
  document.getElementById('deleteContentBtn').addEventListener('click', deleteContent);
}

function bindGenerate() {
  document.getElementById('generateBtn').addEventListener('click', openGenerate);
  document.getElementById('closeGenerate').addEventListener('click', closeGenerate);
  document.getElementById('generateModal').addEventListener('click', e => {
    if (e.target.id === 'generateModal') closeGenerate();
  });
  document.getElementById('doGenerateBtn').addEventListener('click', doGenerate);
  document.getElementById('fillDemoBtn').addEventListener('click', fillDemo);
  document.querySelectorAll('.example-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      document.getElementById('genSource').value = EXAMPLES[chip.dataset.example] || '';
    });
  });
  document.getElementById('toggleAdvanced').addEventListener('click', () => {
    const box = document.getElementById('genAdvanced');
    const open = box.style.display !== 'none';
    box.style.display = open ? 'none' : 'block';
    document.getElementById('toggleAdvanced').textContent = open ? '⚙ 高级参数 ▾' : '⚙ 高级参数 ▴';
  });
}

function openGenerate() {
  document.getElementById('genDate').value = selectedDate;
  document.getElementById('genResult').className = 'gen-result';
  document.getElementById('generateModal').classList.add('show');
  renderTemplateBar();
  if (!document.getElementById('genSource').value) {
    document.getElementById('genSource').value = EXAMPLES['ai-office'];
  }
}
function closeGenerate() {
  document.getElementById('generateModal').classList.remove('show');
}

function getSelectedPlatforms() {
  return Array.from(document.querySelectorAll('.gen-check input:checked')).map(i => i.value);
}

function fillDemo() {
  const platforms = getSelectedPlatforms();
  const date = document.getElementById('genDate').value || todayStr();
  if (platforms.length === 0) { showToast('请先选择至少一个平台'); return; }

  const resultEl = document.getElementById('genResult');
  resultEl.className = 'gen-result show';
  let added = 0;
  platforms.forEach(p => {
    const data = DEMO_CONTENT[p];
    if (!data) return;
    allContent.push({
      id: genId(), platform: p, date: date, type: 'full',
      title: titleOf({ platform: p, data: data }), data: data,
      status: 'draft', createdAt: nowTime(), updatedAt: nowTime()
    });
    added++;
  });
  saveContents();
  resultEl.innerHTML = '<div class="gen-status success">✓ 已填充 ' + added + ' 个平台的示例内容到 ' + formatDate(date) + '。关闭弹窗后切换平台即可查看。</div>';
  showToast('已填充 ' + added + ' 个平台示例');
  renderDay();
}

// 从表单读生成参数
function readGenOptions() {
  const get = id => (document.getElementById(id) || {}).value || '';
  return {
    audience: get('genAudience').trim(),
    tone: get('genTone'),
    length: get('genLength'),
    points: get('genPoints').trim()
  };
}

function buildPrompt(source, platforms, opts) {
  opts = opts || {};
  const formatRules = platforms.map(p => {
    const cfg = PLATFORMS[p];
    const fields = cfg.fields.map(f => '"' + f.key + '": "' + f.label + '"').join(', ');
    return '【' + cfg.name + '】字段：{' + fields + '}。要求：' + cfg.tip;
  }).join('\n');

  const extra = [];
  if (opts.audience) extra.push('目标受众：' + opts.audience);
  if (opts.tone) extra.push('语气风格：' + opts.tone);
  if (opts.length) extra.push('篇幅偏好：' + opts.length);
  if (opts.points) extra.push('必须体现的卖点/信息点：' + opts.points);
  const extraBlock = extra.length ? '\n创作约束：\n' + extra.join('\n') + '\n' : '';

  return '你是资深新媒体内容策划。请把下面的母版素材，改写成指定平台的原生内容格式。\n\n' +
    '母版素材：\n' + source + '\n' + extraBlock + '\n' +
    '各平台字段与格式要求：\n' + formatRules + '\n\n' +
    '请严格按照以下要求输出：\n' +
    '1. 只输出一个 JSON 对象，不要任何解释文字，不要 markdown 代码块。\n' +
    '2. JSON 的键是平台 ID（' + platforms.join(', ') + '），每个键的值是一个对象，包含该平台的所有字段。\n' +
    '3. 每个字段的值是针对该平台重新创作的内容，不是简单复制母版。\n' +
    '4. 遵循各平台的语气、字数、结构要求（如小红书 emoji 分段、抖音短句口语化、B站分镜带时间轴）。\n' +
    '5. 内容必须与母版素材主题一致，不要编造无关信息。\n' +
    '6. 字段值中的换行用 \\n 转义，不要出现未转义的换行符。';
}

// 容错的 JSON 解析：剥离代码块、截取首尾大括号、修常见错误
function parseAIJson(raw) {
  if (!raw) return null;
  let s = String(raw).trim();
  s = s.replace(/^\uFEFF/, '');
  s = s.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end < start) return null;
  s = s.slice(start, end + 1);

  const attempts = [
    s,
    s.replace(/,\s*([}\]])/g, '$1'),
    s.replace(/,\s*([}\]])/g, '$1').replace(/[\u201c\u201d]/g, '"')
  ];
  for (const attempt of attempts) {
    try {
      const parsed = JSON.parse(attempt);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) { /* 继续尝试下一种修复 */ }
  }
  return null;
}

async function callAI(prompt) {
  const isCloud = (settings.aiChannel || 'cloud') === 'cloud';
  return window.electronAPI.ai.smart({
    messages: [
      { role: 'system', content: '你是一个专业的多平台新媒体内容生成助手，只输出合法的 JSON。' },
      { role: 'user', content: prompt }
    ],
    temperature: 0.85,
    model: isCloud ? (settings.cloudModel || 'auto') : undefined
  });
}

function renderError(el, response) {
  el.innerHTML =
    '<div class="gen-status error">✗ 生成失败：' + escapeHtml(response.error) + '</div>' +
    (response.hint ? '<div class="gen-status">' + escapeHtml(response.hint) + '</div>' : '') +
    '<div class="gen-status">如额度不足，可到左下角「设置」切换通道或更换凭证。</div>';
}

// 渲染单个平台结果卡片
function platformCard(p, data, date) {
  const cfg = PLATFORMS[p];
  const fieldsHtml = cfg.fields.map(f => {
    const val = data[f.key] || '';
    if (!val) return '';
    return '<div class="gen-field">' +
        '<span class="gen-field-label">' + escapeHtml(f.label) + '</span>' +
        '<span class="gen-field-value">' + escapeHtml(val) + '</span>' +
      '</div>';
  }).join('');
  return '<div class="gen-output" data-platform="' + p + '">' +
      '<div class="gen-output-head">' +
        '<strong>' + cfg.icon + ' ' + cfg.name + '</strong>' +
        '<span style="font-size:11px;color:#64748b">已保存到 ' + formatDate(date) + '</span>' +
        '<span class="gen-output-btns">' +
          '<button class="copy-btn" data-copy-platform="' + p + '">复制全文</button>' +
          '<button class="copy-btn" data-cover-platform="' + p + '">生成封面</button>' +
          '<button class="copy-btn" data-edit-platform="' + p + '">编辑</button>' +
          '<button class="copy-btn" data-regen-platform="' + p + '">重新生成</button>' +
        '</span>' +
      '</div>' +
      '<div class="gen-output-body">' + fieldsHtml + '</div>' +
    '</div>';
}

function bindResultButtons(resultEl, source, date) {
  resultEl.querySelectorAll('[data-copy-platform]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.copyPlatform;
      const item = allContent.find(c => c.platform === p && c.date === date && c._genBatch === window._genBatchId);
      const target = item || allContent.find(c => c.platform === p && c.date === date);
      if (!target) return;
      copyText(itemToText(target), () => {
        btn.textContent = '✓ 已复制';
        setTimeout(() => { btn.textContent = '复制全文'; }, 1500);
      });
    });
  });
  resultEl.querySelectorAll('[data-cover-platform]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.coverPlatform;
      const item = allContent.find(c => c.platform === p && c.date === date);
      if (!item) { showToast('请先保存内容'); return; }
      closeGenerate();
      openCoverPanel(item);
    });
  });
  resultEl.querySelectorAll('[data-edit-platform]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.editPlatform;
      const item = allContent.find(c => c.platform === p && c.date === date);
      if (!item) return;
      currentPlatform = p;
      closeGenerate();
      switchPlatform(p);
      openContentModal(item.id);
    });
  });
  resultEl.querySelectorAll('[data-regen-platform]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = btn.dataset.regenPlatform;
      regenPlatform(p, source, date, btn);
    });
  });
}

// 单平台重新生成（覆盖同平台同日期最新一条）
async function regenPlatform(p, source, date, btn) {
  if (!source) { showToast('请先填写主题或母版素材'); return; }
  const card = btn.closest('.gen-output');
  const body = card.querySelector('.gen-output-body');
  const orig = body.innerHTML;
  btn.disabled = true;
  btn.textContent = '生成中…';
  body.innerHTML = '<div class="gen-status loading"><span class="spinner"></span> 正在重写 ' + PLATFORMS[p].name + ' 内容…</div>';

  const response = await callAI(buildPrompt(source, [p], readGenOptions()));
  if (!response.success) {
    body.innerHTML = orig;
    btn.disabled = false;
    btn.textContent = '重新生成';
    showToast('重生成失败：' + response.error);
    return;
  }
  const parsed = parseAIJson(response.content);
  const data = parsed && parsed[p];
  if (!data || typeof data !== 'object') {
    body.innerHTML = orig;
    btn.disabled = false;
    btn.textContent = '重新生成';
    showToast('AI 返回格式异常，已保留原内容');
    return;
  }

  const fullData = {};
  PLATFORMS[p].fields.forEach(f => { fullData[f.key] = data[f.key] || ''; });

  // 覆盖：优先覆盖本次生成批次里的那条
  let target = allContent.find(c => c.platform === p && c.date === date && c._genBatch === window._genBatchId);
  if (!target) {
    const sameDay = allContent.filter(c => c.platform === p && c.date === date);
    target = sameDay[sameDay.length - 1];
  }
  if (target) {
    target.data = fullData;
    target.title = titleOf({ platform: p, data: fullData });
    target.updatedAt = nowTime();
  } else {
    allContent.push({
      id: genId(), platform: p, date: date, type: 'full',
      title: titleOf({ platform: p, data: fullData }), data: fullData,
      status: 'draft', createdAt: nowTime(), updatedAt: nowTime(),
      _genBatch: window._genBatchId
    });
  }
  saveContents();

  body.innerHTML = PLATFORMS[p].fields.map(f => {
    const val = fullData[f.key] || '';
    if (!val) return '';
    return '<div class="gen-field">' +
        '<span class="gen-field-label">' + escapeHtml(f.label) + '</span>' +
        '<span class="gen-field-value">' + escapeHtml(val) + '</span>' +
      '</div>';
  }).join('');
  btn.disabled = false;
  btn.textContent = '重新生成';
  showToast(PLATFORMS[p].name + ' 已重新生成');
  renderDay();
}

async function doGenerate() {
  const source = document.getElementById('genSource').value.trim();
  const platforms = getSelectedPlatforms();
  const date = document.getElementById('genDate').value || todayStr();

  if (!source) { showToast('请先填写主题或母版素材'); return; }
  if (platforms.length === 0) { showToast('请至少选择一个平台'); return; }

  const resultEl = document.getElementById('genResult');
  resultEl.className = 'gen-result show';
  resultEl.innerHTML = '<div class="gen-status loading"><span class="spinner"></span> 正在生成 ' + platforms.length + ' 个平台的内容，请稍候…</div>';

  const response = await callAI(buildPrompt(source, platforms, readGenOptions()));
  if (!response.success) { renderError(resultEl, response); return; }

  const parsed = parseAIJson(response.content);
  if (!parsed) {
    resultEl.innerHTML = '<div class="gen-status error">✗ AI 返回格式异常，无法解析。请重试，或换一个模型再试。</div>' +
      '<details class="raw-output"><summary>查看原始返回</summary><pre>' + escapeHtml(response.content) + '</pre></details>';
    return;
  }

  const batchId = genId();
  window._genBatchId = batchId;
  let added = 0;
  const cards = [];

  platforms.forEach(p => {
    const data = parsed[p];
    if (!data || typeof data !== 'object') {
      cards.push('<div class="gen-status error">✗ ' + PLATFORMS[p].name + '：未生成</div>');
      return;
    }
    const fullData = {};
    PLATFORMS[p].fields.forEach(f => { fullData[f.key] = data[f.key] || ''; });
    allContent.push({
      id: genId(), platform: p, date: date, type: 'full',
      title: titleOf({ platform: p, data: fullData }), data: fullData,
      status: 'draft', createdAt: nowTime(), updatedAt: nowTime(),
      _genBatch: batchId
    });
    added++;
    cards.push(platformCard(p, fullData, date));
  });

  saveContents();
  const channelLabel = response.channel === 'custom' ? '自有 API Key' : '免密钥云服务';
  const sourceLabel = '（' + channelLabel + ' · ' + (response.model || 'auto') + '）';

  resultEl.innerHTML = cards.join('') +
    '<div class="gen-status">✓ 共生成 ' + added + ' 个平台的完整内容' + sourceLabel + '，已保存为草稿。可直接复制、单独重写某个平台，或关闭弹窗查看。</div>';
  bindResultButtons(resultEl, source, date);

  showToast('已生成 ' + added + ' 个平台内容');
  renderDay();
}

init();
