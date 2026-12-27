@echo off
setlocal
set "NODE=%~dp0..\node.exe"
if not exist "%NODE%" set "NODE=node"
endlocal & goto :leave_batch_file 2>nul || title %COMSPEC% & "%NODE%" "%~dp0..\src\terminal\main.ts" %*
