@echo off
rem Starts the PriceBot API (port 8000) and the pricing app (http://localhost:5173)
start "PriceBot API" cmd /k "cd /d "%~dp0shopee-scraper" && venv\Scripts\python.exe -m uvicorn api:app --port 8000"
start "PriceBot App" cmd /k "cd /d "%~dp0pricing-app" && npm run dev"
timeout /t 4 >nul
start http://localhost:5173
