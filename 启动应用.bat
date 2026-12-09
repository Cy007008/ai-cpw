@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================
echo    内容生产工作台  Content Studio
echo ============================================
echo.

REM ---------- 1. 检查 Node.js ----------
where node >nul 2>&1
if errorlevel 1 goto NO_NODE

REM ---------- 2. 检查依赖 ----------
if not exist "node_modules\electron\dist\electron.exe" goto NEED_INSTALL

goto LAUNCH

:NEED_INSTALL
echo [首次运行] 未检测到依赖，需要先安装。
echo.
echo 这一步会从 npm 下载 Electron 等依赖，约 100-300MB，
echo 视网络情况需要几分钟。只需执行一次。
echo.
set /p CONFIRM=现在开始安装？(Y/n): 
if /i "%CONFIRM%"=="n" goto ABORT
echo.
echo 正在执行 npm install ...
call npm install
if errorlevel 1 goto INSTALL_FAIL
echo.
echo 依赖安装完成。
echo.

:LAUNCH
echo 正在关闭可能残留的旧窗口...
powershell -NoProfile -Command "Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '*content-studio*' } | Stop-Process -Force -ErrorAction SilentlyContinue" >nul 2>&1
echo 正在启动...
start "" "node_modules\electron\dist\electron.exe" . --disable-gpu --no-sandbox
goto END

:NO_NODE
echo.
echo [错误] 未检测到 Node.js。
echo.
echo 本项目需要 Node.js 18 或更高版本。
echo 请到 https://nodejs.org 下载安装 LTS 版本，
echo 安装后重新双击本文件。
echo.
pause
exit /b 1

:INSTALL_FAIL
echo.
echo [错误] 依赖安装失败。
echo.
echo 常见原因：网络无法访问 npm 源。可尝试：
echo   1. 换用国内镜像： npm config set registry https://registry.npmmirror.com
echo   2. 然后重新双击本文件
echo.
pause
exit /b 1

:ABORT
echo 已取消。
pause
exit /b 0

:END
endlocal
