# Lernwerk auf GitHub Pages veroeffentlichen oder aktualisieren.
# Aufruf:  powershell -NoProfile -ExecutionPolicy Bypass -File tools\publish.ps1
# Voraussetzung: einmalig "gh auth login" ausgefuehrt.

# "Continue": Windows PowerShell 5.1 wertet sonst jede Fehlerausgabe von gh/git als Abbruch.
# Fehler werden unten ueber $LASTEXITCODE geprueft.
$ErrorActionPreference = "Continue"
$gh = "C:\Program Files\GitHub CLI\gh.exe"
$repoName = "lernwerk"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Step($text) { Write-Host ""; Write-Host "==> $text" -ForegroundColor Cyan }

Step "GitHub-Anmeldung pruefen"
& $gh auth status
if ($LASTEXITCODE -ne 0) { throw "Nicht bei GitHub angemeldet. Erst 'gh auth login' ausfuehren." }
$login = (& $gh api user --jq ".login").Trim()
$id = (& $gh api user --jq ".id").Trim()
Write-Host "Angemeldet als $login"

# Git soll fuer github.com die gh-Anmeldung verwenden.
& $gh auth setup-git

Step "Lokales Repository vorbereiten"
if (-not (Test-Path ".git")) { git init -b main | Out-Host }
git config user.name $login
git config user.email "$id+$login@users.noreply.github.com"
if (-not (Test-Path ".nojekyll")) { New-Item -ItemType File ".nojekyll" | Out-Null }

git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  $msg = @'
Lernwerk: Lern-App mit Lernzetteln, Karteikarten und KI-Tutor

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
'@
  git commit -q -m $msg
  Write-Host "Neuer Stand gespeichert."
} else {
  Write-Host "Keine Aenderungen seit dem letzten Hochladen."
}

Step "Auf GitHub hochladen"
& $gh repo view "$login/$repoName" --json name 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  & $gh repo create $repoName --public --description "Lernwerk - Lernzettel, Karteikarten und KI-Tutor als Web-App" --source . --remote origin --push
  if ($LASTEXITCODE -ne 0) { throw "Repository konnte nicht angelegt werden." }
} else {
  $hasOrigin = git remote | Select-String -SimpleMatch "origin"
  if (-not $hasOrigin) { git remote add origin "https://github.com/$login/$repoName.git" }
  git push -u origin main
  if ($LASTEXITCODE -ne 0) { throw "Hochladen fehlgeschlagen." }
}

Step "GitHub Pages einschalten"
& $gh api "repos/$login/$repoName/pages" --silent 2>$null
if ($LASTEXITCODE -ne 0) {
  & $gh api -X POST "repos/$login/$repoName/pages" -f "source[branch]=main" -f "source[path]=/" --silent
  if ($LASTEXITCODE -ne 0) { throw "GitHub Pages konnte nicht eingeschaltet werden." }
  Write-Host "Pages eingeschaltet. Der erste Aufbau dauert 1-2 Minuten."
} else {
  Write-Host "Pages ist schon an, die neue Fassung ist in 1-2 Minuten online."
}

Step "Fertig"
Write-Host "App-Adresse:  https://$login.github.io/$repoName/" -ForegroundColor Green
Write-Host "Repository:   https://github.com/$login/$repoName"
