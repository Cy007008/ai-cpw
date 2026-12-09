// ========== 平台配置（含差异化内容模板） ==========
const PLATFORMS = {
  douyin: {
    name: '抖音', icon: '♪', desc: '短视频脚本 · 完播率为王 · 前3秒钩子', badge: '♪ 抖音',
    fields: [
      { key: 'hook', label: '前3秒钩子', ph: '抛痛点/设悬念，如"还在手动整理会议纪要？"', required: true },
      { key: 'script', label: '口播脚本', type: 'textarea', rows: 5, ph: '短句口语化，30-60秒，中间讲2个卖点', required: true },
      { key: 'bgm', label: 'BGM建议', ph: '热门BGM / 快节奏音乐' },
      { key: 'cover', label: '封面大字标题', ph: '≤10字大字，如"AI一键生成纪要"' },
      { key: 'cta', label: '互动引导', ph: '先点赞，评论区扣"想要"' },
      { key: 'tags', label: '话题标签', ph: '#AI工具 #办公提效 #效率' }
    ],
    tip: '完播率为王：前3秒抓注意力 · 时长30-60秒 · 热门BGM · 引导评论'
  },
  xiaohongshu: {
    name: '小红书', icon: '📕', desc: '图文笔记 · 清单感 · 收藏欲 · 种草分享', badge: '📕 小红书',
    fields: [
      { key: 'title20', label: '笔记标题（≤20字）', ph: '"谁懂啊"/"挖到宝了"开头', required: true },
      { key: 'body', label: '正文（3段·每段卖点+感受）', type: 'textarea', rows: 6, ph: 'emoji分段，语气像闺蜜分享，600字左右', required: true },
      { key: 'cover', label: '封面提示', ph: '3:4 干净带标题，首图即封面' },
      { key: 'save', label: '收藏引导', ph: '结尾引导收藏关注' },
      { key: 'tags', label: '话题标签', ph: '#职场效率 #AI工具 #打工人必备' }
    ],
    tip: '搜索+推荐双驱动：标题≤20字 · emoji分段 · 关键词布局 · 引导收藏'
  },
  shipinhao: {
    name: '视频号', icon: '▶', desc: '短口播 · 重情绪 · 转发裂变', badge: '▶ 视频号',
    fields: [
      { key: 'hook', label: '扎心开头', ph: '一句扎心话，如"你还在为写周报熬夜吗？"', required: true },
      { key: 'script', label: '口播稿', type: 'textarea', rows: 5, ph: '45秒-3分钟，中间给一个方法', required: true },
      { key: 'quote', label: '观点金句（封面用）', ph: '适合分享到聊天的金句' },
      { key: 'cta', label: '转发引导', ph: '发给需要的人' },
      { key: 'tags', label: '话题标签', ph: '#AI提效 #职场干货' }
    ],
    tip: '社交推荐：重情绪共鸣 · 观点金句封面 · 引导转发 · 可挂公众号链接'
  },
  bilibili: {
    name: 'B站', icon: '📺', desc: '分镜脚本 · 深度干货 · 有节奏', badge: '📺 B站',
    fields: [
      { key: 'title', label: '视频标题', ph: '提问式/系列化，如"AI真能提效？实测3个场景"', required: true },
      { key: 'intro', label: '开头10秒（抛问题）', ph: '用一个问题钩住观众', required: true },
      { key: 'storyboard', label: '分镜脚本（三段方法）', type: 'textarea', rows: 6, ph: '每段：时间轴 + 画面提示 + 讲解词', required: true },
      { key: 'chapters', label: '章节标记', ph: '00:00 开场 / 01:20 方法一 / 03:40 方法二' },
      { key: 'cover', label: '封面提示', ph: '16:9 另做带标题字版本' },
      { key: 'cta', label: '结尾引导', ph: '一键三连' }
    ],
    tip: '深度内容生态：横屏16:9 · 5-15分钟 · 分镜+章节 · 提问式标题 · 引导三连'
  },
  wechat: {
    name: '公众号', icon: '💬', desc: '长图文 · 故事钩子 · 情绪共鸣', badge: '💬 公众号',
    fields: [
      { key: 'title', label: '文章标题', ph: '信息型，讲清这篇讲什么', required: true },
      { key: 'story', label: '开篇故事钩子', ph: '用一个真实场景/故事引入', required: true },
      { key: 'body', label: '正文（小标题分层·案例+金句）', type: 'textarea', rows: 7, ph: '1000字左右，从痛点讲到方案', required: true },
      { key: 'action', label: '行动清单', ph: '结尾给读者可执行的步骤' },
      { key: 'cta', label: '关注引导', ph: '引导关注/在看' }
    ],
    tip: '私域阅读：故事开篇 · 小标题分层 · 案例+金句 · 1000字 · 行动清单'
  }
};

const PLATFORM_IDS = Object.keys(PLATFORMS);

// 内容状态
const STATUS = {
  draft:    { label: '草稿',   cls: 'draft' },
  ready:    { label: '待发布', cls: 'ready' },
  published:{ label: '已发布', cls: 'published' }
};

// 内容类型
const TYPE_ICON = { topic: '💡', script: '🎬', note: '📝', full: '📦' };
const TYPE_LABEL = { topic: '选题灵感', script: '视频脚本', note: '图文笔记', full: '全套内容包' };
