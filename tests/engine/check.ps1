# Run in PowerShell with JDK 17+ and the project's Maven dependencies cached.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$classes = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) "roam-engine-$(New-Guid)")
$repo = Join-Path $HOME '.m2/repository'
$cp = @(
    $classes.FullName
    "$root/src/main/resources"
    "$repo/com/google/code/gson/gson/2.11.0/gson-2.11.0.jar"
    "$repo/org/xerial/sqlite-jdbc/3.50.3.0/sqlite-jdbc-3.50.3.0.jar"
    "$repo/jakarta/servlet/jakarta.servlet-api/6.1.0/jakarta.servlet-api-6.1.0.jar"
) -join [IO.Path]::PathSeparator
$sources = Get-ChildItem "$root/src/main/java" -Filter '*.java' -Recurse | Select-Object -ExpandProperty FullName
javac --release 17 -encoding UTF-8 -d $classes.FullName -cp $cp @sources "$PSScriptRoot/EngineCheck.java"
if ($LASTEXITCODE -ne 0) { throw 'Compilation failed' }
java -cp $cp school.ad.model.EngineCheck
if ($LASTEXITCODE -ne 0) { throw 'Engine checks failed' }
