"""Build a static Shanghai journal from the public catalogue; HK is self-contained."""
from pathlib import Path
import json, tarfile, shutil, tempfile
from build import ROOT, WEB, TARGET, write_partner, HOST
from urllib.request import urlopen

if __name__=="__main__":
    with urlopen("https://"+HOST+"/ad-v1/api/sites/travel-2",timeout=12) as response:
        site=json.load(response)
    data=json.loads((ROOT/"src/main/resources/catalog.json").read_text(encoding="utf8"))
    (TARGET/"roam22").mkdir(exist_ok=True,parents=True)
    if site!=next(item for item in data["sites"] if item["id"]=="travel-2"):
        raise ValueError("香港文章目录与本地不一致")
    with tempfile.TemporaryDirectory(dir=TARGET) as tmp:
        folder=Path(tmp)/"journal"
        write_partner(folder,"trip",site,"山野周刊")
        for name in ("index.html","robots.txt","sitemap.xml"):
            path=folder/name
            path.write_text(path.read_text(encoding="utf8").replace("https://trip."+HOST+"/",
                "https://www.xn--fhqu4y0g6tq9c015c.com/"),encoding="utf8")
        for name in ("assets","studio"):
            (folder/name).mkdir()
        for f in [*(WEB/"assets").glob("*.jpg"), WEB/"assets/SOURCES.md",WEB/"assets/LUCIDE-LICENSE.txt",
                  WEB/"studio/watch-cover.webp",WEB/"studio/THREE-LICENSE.txt"]:
            shutil.copyfile(f,folder/f.relative_to(WEB))
        with tarfile.open(TARGET/"roam22/shanghai.tar.gz","w:gz") as archive:
            archive.add(folder,arcname="journal")
        print("Shanghai bundle OK",site["id"],len(site["articles"]))
