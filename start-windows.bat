@echo off
setlocal
cd /d "%~dp0"
title Terraslice

where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>20||(a===20&&b>=9)?0:1)"
if errorlevel 1 goto oldnode

rem Local settings: embedded database in .data, plain-http cookies for localhost
if exist ".env.local" goto envok
>".env.local" echo DATABASE_URL=pglite:./.data/pglite
>>".env.local" echo NEXT_PUBLIC_SITE_URL=http://localhost:3000
>>".env.local" echo INSECURE_COOKIES=1
:envok

rem (Re)install packages on the first run and whenever package-lock.json changes
set "LOCK="
for %%A in ("package-lock.json") do set "LOCK=%%~zA_%%~tA"
set "OLDLOCK="
if exist "node_modules\.lock-stamp" set /p OLDLOCK=<"node_modules\.lock-stamp"
if not exist "node_modules\next\package.json" goto install
if not "%OLDLOCK%"=="%LOCK%" goto install
goto installed
:install
echo Installing packages - this takes a few minutes...
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
>"node_modules\.lock-stamp" echo %LOCK%
if exist ".next" rmdir /s /q ".next"
:installed

if exist ".next\BUILD_ID" goto built
echo Building the app...
call npm run build
if errorlevel 1 goto failed
:built

call npm run db:migrate
if errorlevel 1 goto failed

echo.
echo  Terraslice is running at http://localhost:3000
echo  Keep this window open while you use it. Close it to stop Terraslice.
echo.
call npx next start -p 3000
goto :eof

:nonode
echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this file again.
pause
exit /b 1

:oldnode
echo Terraslice needs Node.js 20.9 or newer. Update it from https://nodejs.org and run this file again.
pause
exit /b 1

:failed
echo.
echo Something went wrong. Scroll up to see the error.
pause
exit /b 1
