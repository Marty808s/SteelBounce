@echo off
title Steel Bounce
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto nonode

if exist "node_modules\vite" goto run
echo.
echo  Prvni spusteni: stahuji soucasti hry. Chvilku to potrva...
echo.
call npm install
if errorlevel 1 goto failed

:run
echo.
echo  Hra se za chvili otevre v prohlizeci.
echo  Spusti se i server pro online hru.
echo  Toto okno nech otevrene, dokud hrajes. Zavrenim okna hru vypnes.
echo.
call npx concurrently --kill-others --names hra,server "npm run dev -w frontend -- --open" "npm run dev -w backend"
if errorlevel 1 goto failed
goto end

:nonode
echo.
echo  Chybi program Node.js, bez nej hra nejde spustit.
echo  Stahni ho z https://nodejs.org (verze LTS), nainstaluj
echo  a potom znovu dvakrat klikni na tento soubor.
echo.
pause
goto end

:failed
echo.
echo  Hru se nepodarilo spustit. Text vyse mi posli, podivam se na to.
echo  Hra potrebuje Node.js 22.12 nebo novejsi. Tvoje verze:
call node -v
echo.
pause

:end
