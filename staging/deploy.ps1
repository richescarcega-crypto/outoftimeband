# Windows PowerShell version of deploy.sh: deploys the STAGING copy (Hosting + Firestore rules + index)
# to the staging project only. Never deploys functions and never the live project.
# Run from the repository folder:  powershell -ExecutionPolicy Bypass -File staging\deploy.ps1
$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot
node build-staging.mjs
if ($LASTEXITCODE -ne 0) { throw 'build-staging.mjs failed' }
$project = (node -e "console.log(require('./firebase-web-config.json').projectId)").Trim()
if ($project -eq '' -or $project -like 'outoftimeband-27c19*') { throw "refusing to deploy: '$project' is not a staging project" }
$firebase = Join-Path $PSScriptRoot '..\workspace-proof\node_modules\.bin\firebase.cmd'
& $firebase deploy --project $project --config firebase.json --only 'hosting,firestore:rules,firestore:indexes' --non-interactive
if ($LASTEXITCODE -ne 0) { throw 'firebase deploy failed' }
Write-Host "Staging: https://$project.web.app"
