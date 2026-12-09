@echo off
chcp 65001 >nul
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
set NODE_OPTIONS=

echo ============================================
echo   内容生产工作台  v1.1.0  (源码版)
echo ============================================
echo 新增：封面生成 · 参数模板 · 发布前检查 · 发布日历 · 历史搜索 · 素材库
echo.

echo 正在关闭可能残留的旧窗口...
powershell -NoProfile -Command "Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*content-studio*' } | Stop-Process -Force -ErrorAction SilentlyContinue" >nul 2>&1

echo 正在启动...
start "" "node_modules\electron\dist\electron.exe" . --disable-gpu --no-sandbox
