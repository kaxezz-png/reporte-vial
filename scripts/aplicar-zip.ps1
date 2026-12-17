# ==========================================================
#  Reporte Vial · aplicar-zip.ps1
#  Aplica la última versión descargada (reporte-vial*.zip en Descargas),
#  avisa si quedan archivos sobrantes y sube todo a GitHub.
#
#  Uso (desde PowerShell):
#    powershell -ExecutionPolicy Bypass -File C:\rv\scripts\aplicar-zip.ps1 -Mensaje "Versión 0.4: ..."
# ==========================================================
param(
  [Parameter(Mandatory = $true)][string]$Mensaje,
  [string]$Repo = 'C:\rv',
  [string]$Zip
)
$ErrorActionPreference = 'Stop'

# 1. Buscar el zip más reciente en Descargas (sirve aunque se llame "reporte-vial (1).zip")
if (-not $Zip) {
  $ultimo = Get-ChildItem "$HOME\Downloads" -Filter 'reporte-vial*.zip' |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $ultimo) { throw 'No encontré ningún reporte-vial*.zip en Descargas.' }
  $Zip = $ultimo.FullName
}
if (-not (Test-Path (Join-Path $Repo '.git'))) {
  throw "No encontré el repositorio en $Repo. Primero haz: git clone https://github.com/kaxezz-png/reporte-vial.git $Repo"
}
Write-Host "Zip:          $Zip" -ForegroundColor Cyan
Write-Host "Repositorio:  $Repo" -ForegroundColor Cyan

# 2. Descomprimir en una carpeta temporal y ubicar la raíz del proyecto
$tmp = Join-Path $env:TEMP ('rv-' + [guid]::NewGuid().ToString('N'))
Expand-Archive -Path $Zip -DestinationPath $tmp -Force
$raiz = Get-ChildItem $tmp -Recurse -Filter 'index.html' |
  Where-Object { Test-Path (Join-Path $_.DirectoryName 'panel.html') } |
  Select-Object -First 1
if (-not $raiz) { Remove-Item $tmp -Recurse -Force; throw 'El zip no trae index.html y panel.html.' }
$origen = $raiz.DirectoryName

# 3. Detectar archivos del repositorio que ya no vienen en la versión nueva
$nuevos = Get-ChildItem $origen -Recurse -File -Force |
  ForEach-Object { $_.FullName.Substring($origen.Length + 1) }
$actuales = Get-ChildItem $Repo -Recurse -File -Force |
  Where-Object { $_.FullName -notlike "$Repo\.git\*" } |
  ForEach-Object { $_.FullName.Substring($Repo.Length + 1) }
$sobrantes = @($actuales | Where-Object { $nuevos -notcontains $_ })

# 4. Copiar la versión nueva sobre el repositorio
robocopy $origen $Repo /E /XD .git /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Remove-Item $tmp -Recurse -Force; throw 'Falló la copia de archivos.' }
Remove-Item $tmp -Recurse -Force

if ($sobrantes.Count -gt 0) {
  Write-Host ''
  Write-Host 'Estos archivos ya no vienen en la versión nueva:' -ForegroundColor Yellow
  $sobrantes | ForEach-Object { Write-Host "  $_" }
  $r = Read-Host '¿Borrarlos? Git guarda una copia en el historial (s/n)'
  if ($r -eq 's') { $sobrantes | ForEach-Object { Remove-Item (Join-Path $Repo $_) -Force } }
}

# 5. Guardar la versión en Git y subirla a GitHub
Set-Location $Repo
git add -A
Write-Host ''
Write-Host 'Cambios que se van a subir:' -ForegroundColor Cyan
git status --short
git commit -m $Mensaje
if ($LASTEXITCODE -ne 0) { Write-Host 'No había cambios para guardar.' -ForegroundColor Yellow; exit 0 }
git push
if ($LASTEXITCODE -eq 0) {
  Write-Host ''
  Write-Host 'Listo: la versión quedó en GitHub. Revisa Actions en 1 o 2 minutos.' -ForegroundColor Green
} else {
  Write-Host 'El push falló. Manda una captura de este mensaje.' -ForegroundColor Red
}
