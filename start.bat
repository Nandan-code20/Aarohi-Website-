@echo off
REM Windows: double-click this file. First run installs everything, builds the website,
REM fills the database and creates the admin. Later runs just start the site.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist client\node_modules (cd client & call npm install & cd ..)
cd client & call npm run build & cd ..
if not exist server\node_modules (cd server & call npm install & cd ..)
if not exist server\.env copy server\.env.example server\.env >nul
if not exist server\data\aarohi.db (cd server & call npm run seed & call npm run create-admin -- admin123@gmail.com admin@123 & cd ..)
cd server & call npm run --silent add-testimonials & cd ..
echo.
echo Aarohi is running at http://localhost:3000/aarohi  (admin: admin123@gmail.com / admin@123 - you will be asked to change it)
echo E-mail links and SMS codes appear in this window. Close the window to stop.
start "" http://localhost:3000/aarohi
cd server & call npm start
