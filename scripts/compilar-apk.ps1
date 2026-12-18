# ==========================================================
#  Reporte Vial · compilar-apk.ps1
#  Convierte la app web en una app Android (APK) con Capacitor,
#  la firma con tu llave y deja reporte-vial.apk en el Escritorio.
#
#  Uso (desde PowerShell):
#    powershell -ExecutionPolicy Bypass -File C:\rv\scripts\compilar-apk.ps1
# ==========================================================
param(
  [string]$Repo = 'C:\rv',
  [string]$Llave = 'C:\rv-llave\reporte-vial.jks',
  [string]$Alias = 'reportevial'
)
$ErrorActionPreference = 'Stop'

function Paso($texto) { Write-Host ''; Write-Host "==> $texto" -ForegroundColor Cyan }
function Revisar($que) { if ($LASTEXITCODE -ne 0) { throw "Falló: $que. Manda una captura de este mensaje." } }

Set-Location $Repo
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr' }
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$env:ANDROID_HOME = $sdk
$version = (Get-Content (Join-Path $Repo 'package.json') -Raw | ConvertFrom-Json).version
Write-Host "Reporte Vial $version" -ForegroundColor Green

# 1. Dependencias de Capacitor (solo la primera vez)
if (-not (Test-Path (Join-Path $Repo 'node_modules\@capacitor\android'))) {
  Paso 'Instalando Capacitor (solo la primera vez, puede tardar unos minutos)'
  npm install --no-audit --no-fund
  Revisar 'npm install'
  npx cap telemetry off | Out-Null
}

# 2. Copiar la app web a la carpeta www, que es la que va dentro del APK
Paso 'Preparando la app web'
$www = Join-Path $Repo 'www'
if (Test-Path $www) { Remove-Item $www -Recurse -Force }
New-Item -ItemType Directory $www | Out-Null
$partes = 'index.html', 'panel.html', 'mis-reportes.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'iconos', 'vendor'
foreach ($p in $partes) { Copy-Item (Join-Path $Repo $p) $www -Recurse -Force }

# 3. Proyecto Android (se crea la primera vez y se actualiza cada vez)
if (-not (Test-Path (Join-Path $Repo 'android'))) {
  Paso 'Creando el proyecto Android (solo la primera vez)'
  npx cap add android
  Revisar 'cap add android'
}
Paso 'Copiando la app web al proyecto Android'
npx cap sync android
Revisar 'cap sync android'

# 4. Personalizar: permisos, ícono, pantalla de carga, versión y ruta del SDK
Paso 'Aplicando ícono, permisos y versión'
$main = Join-Path $Repo 'android\app\src\main'
$manifiesto = Join-Path $main 'AndroidManifest.xml'
$xml = Get-Content $manifiesto -Raw
if ($xml -notmatch 'ACCESS_FINE_LOCATION') {
  $permisos = @'
<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />
'@
  $xml = $xml.Replace('<uses-permission android:name="android.permission.INTERNET" />', $permisos.TrimEnd())
  [IO.File]::WriteAllText($manifiesto, $xml)
}
Get-ChildItem (Join-Path $main 'res') -Recurse -Filter 'splash.png' | Remove-Item -Force
robocopy (Join-Path $Repo 'android-recursos\res') (Join-Path $main 'res') /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'Falló la copia de íconos.' }

$partesVersion = $version.Split('.') | ForEach-Object { [int]$_ }
$codigo = $partesVersion[0] * 10000 + $partesVersion[1] * 100 + $partesVersion[2]
$gradle = Join-Path $Repo 'android\app\build.gradle'
$g = Get-Content $gradle -Raw
$g = $g -replace 'versionCode \d+', "versionCode $codigo"
$g = $g -replace 'versionName "[^"]*"', "versionName `"$version`""
[IO.File]::WriteAllText($gradle, $g)
$rutaSdk = $sdk.Replace('\', '\\').Replace(':', '\:')
[IO.File]::WriteAllText((Join-Path $Repo 'android\local.properties'), "sdk.dir=$rutaSdk`n")

# 5. Llave de firma: se guarda FUERA del repositorio, porque el repositorio es público
$plana = $null
if (-not (Test-Path $Llave)) {
  Paso 'Creando tu llave de firma (solo la primera vez)'
  Write-Host 'Elige una contraseña de al menos 8 caracteres y ANÓTALA en un lugar seguro.' -ForegroundColor Yellow
  Write-Host 'Sin esa contraseña no podrás publicar actualizaciones de la app.' -ForegroundColor Yellow
  while ($true) {
    $c1 = Read-Host 'Contraseña de la llave' -AsSecureString
    $c2 = Read-Host 'Repite la contraseña' -AsSecureString
    $p1 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($c1))
    $p2 = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($c2))
    if ($p1 -ne $p2) { Write-Host 'No coinciden. Inténtalo de nuevo.' -ForegroundColor Red; continue }
    if ($p1.Length -lt 8) { Write-Host 'Debe tener al menos 8 caracteres.' -ForegroundColor Red; continue }
    $plana = $p1; break
  }
  New-Item -ItemType Directory (Split-Path $Llave) -Force | Out-Null
  & (Join-Path $env:JAVA_HOME 'bin\keytool.exe') -genkeypair -keystore $Llave -alias $Alias -keyalg RSA -keysize 2048 -validity 10000 -storepass $plana -keypass $plana -dname 'CN=Camilo Munoz, O=Reporte Vial, L=Lo Barnechea, C=CL'
  Revisar 'crear la llave'
  Write-Host "Llave creada en $Llave. Haz una copia de respaldo de ese archivo." -ForegroundColor Green
} else {
  $c = Read-Host 'Contraseña de tu llave de firma' -AsSecureString
  $plana = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($c))
}

# 6. Compilar
Paso 'Compilando el APK (la primera vez descarga Gradle y tarda varios minutos)'
Push-Location (Join-Path $Repo 'android')
.\gradlew.bat assembleRelease
$resultado = $LASTEXITCODE
Pop-Location
if ($resultado -ne 0) { throw 'Falló la compilación. Manda una captura de las últimas líneas en rojo.' }

# 7. Alinear y firmar con las herramientas del SDK
Paso 'Firmando el APK'
$herramientas = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory |
  Sort-Object { [version](($_.Name -split '-')[0]) } -Descending | Select-Object -First 1
if (-not $herramientas) { throw 'No encontré las build-tools del SDK de Android.' }
$salida = Join-Path $Repo 'android\app\build\outputs\apk\release'
$sinFirma = Join-Path $salida 'app-release-unsigned.apk'
$alineado = Join-Path $salida 'app-release-alineado.apk'
$firmado = Join-Path $salida 'reporte-vial.apk'
& (Join-Path $herramientas.FullName 'zipalign.exe') -f -p 4 $sinFirma $alineado
Revisar 'zipalign'
$env:RV_CLAVE = $plana
& (Join-Path $herramientas.FullName 'apksigner.bat') sign --ks $Llave --ks-key-alias $Alias --ks-pass env:RV_CLAVE --key-pass env:RV_CLAVE --out $firmado $alineado
$firma = $LASTEXITCODE
Remove-Item Env:\RV_CLAVE
$plana = $null
if ($firma -ne 0) { throw 'Falló la firma. Revisa que la contraseña sea la correcta.' }

# 8. Dejar el APK en el Escritorio
$escritorio = [Environment]::GetFolderPath('Desktop')
Copy-Item $firmado (Join-Path $escritorio 'reporte-vial.apk') -Force
Write-Host ''
Write-Host "Listo: reporte-vial.apk ($version) quedó en tu Escritorio." -ForegroundColor Green
