@echo off
setlocal
cd /d "%~dp0"

set PORT=4173
set URL=http://localhost:%PORT%

echo ================================================
echo   SF Aim Trainer - Offline-First 3D FPS PWA
echo ================================================
echo.
echo Serving from: "%cd%"
echo Local URL:    %URL%
echo.
echo Keep this window open while launching or installing the PWA.
echo Press Ctrl+C or close this window to stop the server.
echo.

:: Open browser shortly after starting server
start "" "%URL%"

where python >nul 2>nul
if %errorlevel%==0 (
    python -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 -m http.server %PORT% --bind 127.0.0.1
    goto :end
)

where node >nul 2>nul
if %errorlevel%==0 (
    node -e "const http=require('http'),fs=require('fs'),path=require('path');const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};http.createServer((req,res)=>{let u=req.url.split('?')[0];if(u==='/')u='/index.html';const p=path.join(process.cwd(),u);if(!p.startsWith(process.cwd())||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream'});fs.createReadStream(p).pipe(res);}).listen(%PORT%,'127.0.0.1',()=>console.log('Node server listening on %URL%'));"
    goto :end
)

echo [ERROR] Neither Python nor Node.js was found in PATH.
echo Please install Python 3 or Node.js to run the local server.
pause

:end
endlocal
