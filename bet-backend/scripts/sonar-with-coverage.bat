@echo off
REM Run tests with coverage, then SonarScanner.
REM Coverage is required for SonarQube to show test coverage (otherwise you get 0%%).
REM See README.md and docs/SONARQUBE.md.
REM
REM Required env (set before running):
REM   SONAR_HOST_URL  e.g. http://localhost:9000
REM   SONAR_TOKEN     Token from SonarQube (My Account -> Security -> Generate Tokens)
REM Optional:
REM   SONAR_PROJECT_KEY  Override project key (e.g. BET for dashboard id=BET). Default: from sonar-project.properties (bet-backend)
REM
REM From repo root: scripts\sonar-with-coverage.bat

setlocal
cd /d "%~dp0\.."

echo [1/3] Running tests with coverage (src)...
uv run pytest tests/ --cov=src --cov-report=xml:coverage.xml --no-cov-on-fail -q
if errorlevel 1 (
  echo Tests failed. Fix tests before running SonarScanner. Coverage report not updated.
  exit /b 1
)

if not exist coverage.xml (
  echo coverage.xml was not created. Check pytest-cov and paths.
  exit /b 1
)
echo Coverage report written to coverage.xml

echo.
echo [2/3] Checking Sonar env...
if "%SONAR_HOST_URL%"=="" (
  echo WARNING: SONAR_HOST_URL is not set. Set it e.g.: set SONAR_HOST_URL=http://localhost:9000
)
if "%SONAR_TOKEN%"=="" (
  echo WARNING: SONAR_TOKEN is not set. Get a token from SonarQube: My Account -^> Security -^> Generate Tokens
)

echo.
echo [3/3] Running SonarScanner...
set "SCANNER_OPTS="
if not "%SONAR_TOKEN%"=="" (
  set "SCANNER_OPTS=-D sonar.projectKey=%SONAR_PROJECT_KEY%"
  echo Using project key: %SONAR_PROJECT_KEY% (dashboard: %SONAR_HOST_URL%/dashboard?id=%SONAR_PROJECT_KEY%%)
)
sonar-scanner.bat %SCANNER_OPTS%
exit /b %errorlevel%
