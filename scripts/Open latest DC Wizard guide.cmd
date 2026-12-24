@echo off
powershell.exe -NoProfile -File "%~dp0Launch DC Wizard.ps1" -CentralRoot "%~dp0." -GuideOnly
if errorlevel 1 pause
