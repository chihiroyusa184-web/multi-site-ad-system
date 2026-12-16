param([string]$Tomcat = 'D:/yingyong/apache-tomcat-11.0.27')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$temp = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) "roam-http-$(New-Guid)")).FullName
$repo = Join-Path $HOME '.m2/repository'
$classes = "$temp/app/WEB-INF/classes"
$lib = "$temp/app/WEB-INF/lib"
New-Item -ItemType Directory -Path $classes,$lib -Force | Out-Null
Copy-Item "$repo/com/google/code/gson/gson/2.11.0/gson-2.11.0.jar","$repo/org/xerial/sqlite-jdbc/3.50.3.0/sqlite-jdbc-3.50.3.0.jar" -Destination $lib
Copy-Item "$root/src/main/resources/*" -Destination $classes -Recurse
Copy-Item "$root/src/main/webapp/*.html" -Destination "$temp/app"
$sources = Get-ChildItem "$root/src/main/java" -Filter '*.java' -Recurse | Select-Object -ExpandProperty FullName
$cp = @("$Tomcat/lib/*", "$Tomcat/bin/tomcat-juli.jar","$lib/*") -join [IO.Path]::PathSeparator
javac --release 17 -encoding UTF-8 -d $classes -cp $cp @sources
if ($LASTEXITCODE -ne 0) { throw 'Application compilation failed' }
javac --release 17 -encoding UTF-8 -d $temp -cp $cp "$PSScriptRoot/ConsoleCheck.java"
if ($LASTEXITCODE -ne 0) { throw 'Console test compilation failed' }
java -cp ($temp + [IO.Path]::PathSeparator + $cp) ConsoleCheck $temp $Tomcat
if ($LASTEXITCODE -ne 0) { throw 'Console checks failed' }
