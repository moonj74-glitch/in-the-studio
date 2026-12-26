@echo off
rem In the Studio - local test build. Serves this folder at http://localhost:8714 and opens it.
cd /d "%~dp0"
where py >nul 2>nul && (start "" http://localhost:8714/index.html & py -m http.server 8714 --bind 127.0.0.1 & goto :eof)
rem Windows has a stand-in python.exe that only opens the Store, so ask Python to do something first.
python -c "" >nul 2>nul && (start "" http://localhost:8714/index.html & python -m http.server 8714 --bind 127.0.0.1 & goto :eof)
echo Python was not found. Opening index.html directly instead (this works too).
start "" "%~dp0index.html"
pause
