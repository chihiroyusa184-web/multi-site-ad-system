"""检查站点地图、网页正文及规范网址。参数为应用地址，可使用本机测试端口。"""
import concurrent.futures
from urllib.request import urlopen
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

ROOT='https://xn--4rr70v.site/ad-v1/'
base=sys.argv[1] if len(sys.argv)>1 else ROOT
class Parser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links=[]
        self.heading=False
    def handle_starttag(self,tag,attrs):
        values=dict(attrs)
        if tag=='link' and values.get('rel')=='canonical':
            self.links.append(values['href'])
        if tag=='h1':
            self.heading=True

def fetch(url):
    with urlopen(url,timeout=10) as r:
        assert r.status==200,url
        return r.read().decode('utf-8')

def check(url):
    assert url.startswith(ROOT),url
    page=fetch(base+url[len(ROOT):])
    parser=Parser()
    parser.feed(page)
    assert parser.heading and parser.links==[url],(url,parser.links)
    assert 'content="noindex"' not in page,url

xml=ET.fromstring(fetch(base+'sitemap.xml'))
links=[e.text for e in xml.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
assert len(set(links))==len(links)
import json
assert len(links)==len(json.loads(fetch(base+'api/sites'))['sites'])+len([x for x in links if 'ad.html?id=' in x])+3
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    list(pool.map(check,links))
print('PASS',len(links),'pages with canonical URLs, headings and unique locations')
