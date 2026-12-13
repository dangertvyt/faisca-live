@echo off
title Faisca Teclas
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 faisca_teclas.py
) else (
  python faisca_teclas.py
)
if errorlevel 1 (
  echo.
  echo Instale Python 3 para Windows, incluindo Tkinter, e tente novamente.
  pause
)
