"""Upgrade the 2.1 Hong Kong WAR while preserving the server, configuration and data."""
from pathlib import Path
import hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.request, zipfile

BASE = "81ded8c70a7a55bf7c8b23c8917615a997feedf3724fc1dab6627f3aef51b242"
WAR = Path("/opt/roam-public/tomcat/webapps/ad-v1.war")
SERVICE = "roam-public.service"
ROOT = "http://127.0.0.1:18090/ad-v1/"
FILES = ("partners.html", "app.js", "network.js", "network.css", "partner.html", "partner.js",
         "index.html","site.html","ad.html","ads.html","console.html","saved.html","stats.html",
         "style.css","assets/campus-care.svg","WEB-INF/classes/catalog.json")
JAVA = ("controller/ApiServlet", "controller/PageMetadataFilter", "model/DemoWallet", "model/DemoWallet$Offer")

def check(ok, message):
    if not ok:
        raise RuntimeError(message)

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def assemble(source, dest, data):
    check(digest(source) == BASE, "版本不匹配，原文件保持不变")
    with zipfile.ZipFile(source) as old, zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as new:
        for item in old.infolist():
            if item.filename not in data:
                new.writestr(item, old.read(item))
        for path, contents in data.items():
            new.writestr(path, contents)
    with zipfile.ZipFile(dest) as output:
        check(output.testzip() is None, "应用校验失败")

def ready():
    for _ in range(40):
        try:
            def get(path):
                with urllib.request.urlopen(ROOT+path, timeout=4) as r:
                    return r.read()
            if (b"network.css" in get("partners.html") and
                json.loads(get("api/ads/ad-campus-care"))["landingUrl"] == "https://www.cqhisbigsb.cn/" and
                b"scheduleCampusPopup" in get("app.js") and b"<svg" in get("assets/campus-care.svg") and
                b"SHANGHAI" in get("network.js") and
                json.loads(get("api/demo-wallet"))["balance"] == 20 and
                json.loads(get("api/console"))["demo"] is False and
                json.loads(get("api/sites/travel-2"))["articles"]):
                return True
        except Exception:
            pass
        time.sleep(1)
    return False

def install():
    import fcntl
    check(os.geteuid()==0, "请使用 sudo python3 运行")
    lock=open("/run/roam-deploy.lock","a")
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    check(WAR.is_file() and not WAR.is_symlink() and WAR.stat().st_uid==0,"请在香港的漫游服务器上运行")
    subprocess.run(["systemctl","is-active","--quiet",SERVICE],check=True)
    with zipfile.ZipFile(sys.argv[0]) as package:
        data={name:package.read("patch/"+name) for name in [*FILES,*("WEB-INF/classes/school/ad/"+n+".class" for n in JAVA)]}
    with zipfile.ZipFile(WAR) as w:
        if all(name in w.namelist() and w.read(name)==value for name,value in data.items()):
            check(ready(),"已安装，服务检查未通过")
            print("已是 2.4，检查通过")
            return
    check(shutil.disk_usage(WAR.parent).free > 130*1024*1024, "磁盘空间不足")
    with tempfile.TemporaryDirectory(dir=WAR.parent) as td:
        tmp=Path(td)/"next.war"
        assemble(WAR,tmp,data)
        tmp.chmod(0o644)
        backup=Path(tempfile.mkdtemp(dir="/var/backups",prefix="roam21-"))/"ad-v1.war"
        shutil.copy2(WAR,backup)
        check(digest(backup)==BASE,"备份校验失败，操作停止")
        print("备份已就绪",backup,flush=True)
        try:
            os.replace(tmp,WAR)
            subprocess.run(["systemctl","restart",SERVICE],check=True,timeout=90)
            check(ready(),"应用检查未通过")
        except BaseException:
            shutil.copy2(backup,tmp)
            os.replace(tmp,WAR)
            subprocess.run(["systemctl","restart",SERVICE],check=True,timeout=90)
            print("已还原 2.1")
            raise
    print("ROAM 2.4 已更新，校园广告与香港独立模式已就绪。")

def build():
    root=Path(__file__).resolve().parents[2]
    work=root/"target/roam24"
    work.mkdir(parents=True,exist_ok=True)
    source=Path(sys.argv[1])
    with zipfile.ZipFile(root/"target/ad-v1.war") as compiled:
        data={name:compiled.read(name) for name in [*FILES,*("WEB-INF/classes/school/ad/"+n+".class" for n in JAVA)]}
    check(b"ad-campus-care" in data["WEB-INF/classes/catalog.json"], "请先构建 2.4 WAR")
    assemble(source,work/"ad-v1.war",data)
    path=work/"roam24.pyz"
    with zipfile.ZipFile(path,"w",zipfile.ZIP_DEFLATED) as package:
        package.write(__file__,"__main__.py")
        for name,contents in data.items():
            package.writestr("patch/"+name,contents)
    print(path, path.stat().st_size, digest(path))

if __name__=="__main__":
    if __file__.endswith("update24.py"):
        build()
    else:
        install()
