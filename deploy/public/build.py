"""构建官网及两个静态合作站。只接收原服务器公开的文章目录，不复制数据库。"""
import argparse
import html
import json
from pathlib import Path
import shutil
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / 'src/main/webapp'
TARGET = ROOT / 'target'
HERE = Path(__file__).resolve().parent
HOST = 'xn--4rr70v.site'
CHANNELS = [('time', 'watch-1', '时计研究所'), ('trip', 'travel-2', '山野周刊')]


def write_partner(dest, slug, item, name):
    dest.mkdir(parents=True)
    esc = html.escape
    origin = f'https://{slug}.{HOST}/'
    stories = ''.join(f'<h2>{esc(a["title"])}</h2><p>{esc(a["summary"])}</p>' for a in item['articles'])
    page = f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{name} · 漫游 ROAM 合作站</title>
<meta name="description" content="{esc(item['description'])}">
<link rel="canonical" href="{origin}">
<link rel="icon" href="mark.svg"><link rel="stylesheet" href="style.css?v=2.1">
<script type="module" src="partner.js?v=2.1"></script></head>
<body class="channel"><main id="main"><h1>{name}</h1><p>{esc(item['description'])}</p>
{stories}<a href="https://{HOST}/ad-v1/partners.html">漫游合作站</a></main>
<div id="toast" role="status"></div></body></html>
"""
    for path, data in {
        'index.html': page,
        'site.json': json.dumps(item, ensure_ascii=False),
        'robots.txt': f'User-agent: *\nAllow: /\nSitemap: {origin}sitemap.xml\n',
        'sitemap.xml': '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                       f'<url><loc>{origin}</loc></url></urlset>\n'
    }.items():
        (dest / path).write_text(data, encoding='utf8')
    for asset in ('partner.js', 'style.css', 'mark.svg'):
        shutil.copyfile(WEB / asset, dest / asset)


def build(tomcat, source):
    war = TARGET / 'ad-v1.war'
    with zipfile.ZipFile(war) as app:
        if 'sitemap.xml' in app.namelist():
            raise ValueError('发现旧静态地图，请执行 mvn clean package 后重试')
        for path in WEB.rglob('*'):
            if path.is_file() and app.read(path.relative_to(WEB).as_posix()) != path.read_bytes():
                raise ValueError(f'请先重新构建 WAR，文件有更新 {path.name}')
        catalog = json.loads(app.read('WEB-INF/classes/catalog.json'))
    sites = {s['id']: s for s in catalog['sites']}
    feed = {s['id']: s for s in json.loads(source.read_text(encoding='utf-8-sig'))['sites']}
    output = TARGET / 'roam-public.tar.gz'
    with tempfile.TemporaryDirectory(dir=TARGET) as tmp:
        stage = Path(tmp) / 'roam'
        for slug, key, label in CHANNELS:
            item = feed[key]
            if item != sites[key]:
                raise ValueError(f'内容服务器与 WAR 的文章不一致 {key}，请核实版本后发布')
            write_partner(stage / 'public' / slug, slug, item, label)
        # 只分发图片、前端脚本和公开文章。管理端、配置和数据均不放入合作站目录。
        shared = stage / 'public/shared'
        (shared / 'studio').mkdir(parents=True)
        (shared / 'assets').mkdir()
        for asset in [*(WEB / 'assets').glob('*.jpg'), WEB / 'assets/SOURCES.md',
                      WEB / 'assets/LUCIDE-LICENSE.txt', WEB / 'studio/THREE-LICENSE.txt',
                      WEB / 'studio/watch-cover.webp']:
            shutil.copyfile(asset, shared / asset.relative_to(WEB))
        # 运行时白名单。排除本机用户设置、证书、日志和其他 webapps。
        home = stage / 'tomcat'
        for file in ['LICENSE', 'NOTICE', 'bin/bootstrap.jar', 'bin/tomcat-juli.jar',
                     'conf/catalina.properties', 'conf/web.xml', 'conf/context.xml',
                     'conf/jaspic-providers.xml', 'conf/jaspic-providers.xsd',
                     'conf/logging.properties'] + ['lib/' + p.name for p in (tomcat / 'lib').glob('*.jar')]:
            (home / file).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(tomcat / file, home / file)
        (home / 'webapps').mkdir()
        shutil.copyfile(war, home / 'webapps/ad-v1.war')
        shutil.copyfile(HERE / 'server.xml', home / 'conf/server.xml')
        for file in ['roam.service', 'roam.caddy', 'install.sh']:
            (stage / file).write_bytes((HERE / file).read_bytes().replace(b'\r\n',b'\n'))
        temp = Path(tmp) / output.name
        with tarfile.open(temp, 'w:gz', compresslevel=3, format=tarfile.GNU_FORMAT) as tar:
            tar.add(stage, arcname='roam')
        temp.replace(output)
    print(output, len(sites), 'sites,', len(catalog['ads']), 'ads,', len(CHANNELS), 'partners')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--tomcat', type=Path, required=True)
    args.add_argument('--feed', type=Path, required=True)
    opt = args.parse_args()
    build(opt.tomcat, opt.feed)
