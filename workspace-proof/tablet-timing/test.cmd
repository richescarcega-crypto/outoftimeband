@echo off
rem The tablet timing test (TABLET-TEST.md), run with the copy of Node that step 3 puts in work\.
"%~dp0work\node-v24.24.0-win-x64\node.exe" "%~dp0run.mjs" %*
