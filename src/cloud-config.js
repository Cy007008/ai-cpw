// WorkBuddy 云服务公开配置（免密钥 LLM 调用）
//
// 【重要】这个文件会提交到 Git 仓库，**不要在这里填真实的 publishableKey**。
//
// 如何配置自己的云服务：
//   1. 复制 src/cloud-config.local.js.example 为 src/cloud-config.local.js
//   2. 填入你的 endpoint 和 publishableKey
//   3. cloud-config.local.js 已被 .gitignore 忽略，不会泄露
//
// 也可以用环境变量覆盖：
//   CLOUD_ENDPOINT / CLOUD_PUBLISHABLE_KEY
//
// publishableKey 是「免密钥云服务」的调用凭证，谁拿到都能消耗对应账号的额度。
module.exports = {
  endpoint: '',
  publishableKey: ''
};
