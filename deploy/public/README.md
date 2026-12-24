# 漫游 2.2 香港主站与上海内容站

香港的 Tomcat 单独运行官网、两组文章、推荐服务、统计与课堂余额。上海只发布山野周刊静态页。上海下线时不影响香港的进程、数据和域名。

| 位置 | 作用 |
|---|---|
| [香港主站](https://xn--4rr70v.site/ad-v1/partners.html) | 打开合作站，时计研究所由香港提供，山野周刊优先加载上海页面 |
| [香港独立演示](https://xn--4rr70v.site/ad-v1/partners.html?mode=hk) | 两份内容都取自香港，不向上海发请求 |
| [上海山野周刊](https://www.xn--fhqu4y0g6tq9c015c.com/) | 只提供文章与展示素材，单独打开时不向广告中心发送阅读事件 |

主站通过 iframe 嵌入文章。父子窗口通过 postMessage 通信，核对来源和窗口。未授权时不发送阅读事件。4.5 秒内未收到上海站的就绪消息，页面替换为香港副本。读者主动选择“仅用香港”也可立即切换。课堂预算由香港 Session 维护，内置广告对同一展示只结算一次，不和后台的广告计划混算。

## 2.2 部署与验证

1. 从仓库构建时直接用 Maven 打包整个应用。香港使用 2.2 的 WAR 和 roam.service。保留既有数据目录，网站入口只需配置广告.site。旧的 time 和 trip 子域名不再是依赖。
2. 如需更新本次特定的 2.1 安装，可以使用 update22.py 生成增量包。保留原 2.1 WAR 在 target/ad-v1.war，先将更改后的 Java 类按包名编译到 target/roam22/classes，再运行 python deploy/public/update22.py。对其他基础版本应重新构建完整 WAR。增量包只修改广告 WAR，先校验旧版摘要并保存备份，启动检查失败时还原，不修改其他服务和数据库。
3. 上海站可单独发布。运行 python deploy/public/shanghai.py 对照香港公开文章，解压输出的 shanghai.tar.gz，将 journal 目录作为 /srv/roam-journal，导入 shanghai.caddy。先备份、验证主配置再重新加载 Caddy。无需在上海启动数据库或 Java。
4. 测试用 node tests/network22.cjs http://127.0.0.1:18832。该地址应为测试 Tomcat，按需指定 PLAYWRIGHT_CORE 和 CHROME_PATH。默认执行独立模式、阻断上海、连接上海三种场景。将地址改为 public 会在官网产生模拟统计，使用独立浏览器会话，结束时关闭个性化。

## 2.1 历史流程

以下内容仅供重建旧版环境时参考。2.2 不需要为上海内容站迁移香港域名。

部署目标为已配置 Caddy 的 Ubuntu，JRE 17 或更新版本。合作站分别拥有独立的 HTTPS 地址。两台服务器分工如下。

1. 内容服务器通过已授权的 SSH 连接提供公开文章。发布时在服务器本机读取 GET /ad-v1/api/sites，保存响应为发布机上的 publisher.json。应用端口只绑定回环地址，发布包不含身份信息或数据库。
2. 香港服务器运行官网、推荐服务和两份独立的合作站页面。构建时对照 WAR 里的文章 ID 和内容，若不一致则停止发布。原服务器临时离线时，香港站仍能使用上次发布的内容。修改内容后需重新发布。该方案在发布时同步，两台服务器之间没有实时用户数据同步。

## 构建

在项目根目录执行以下命令。Tomcat 采用未改动的 Apache Tomcat 11.0.27 二进制发行版。公开包只包含运行所需的文件、许可和公开内容。

    mvn clean package
    python deploy/public/build.py --tomcat /path/to/apache-tomcat-11.0.27 --feed /path/to/publisher.json

离线复现时可把 --feed 指向 src/main/resources/catalog.json。产物为 target/roam-public.tar.gz。托管主机应使用受维护并已安装安全更新的 JRE 和 Tomcat。

## 香港服务器

先核对实际网关进程、配置路径和现有域名。使用可信发布包并核对 SHA-256。首次安装在专用目录解压，在展开的 roam 目录执行下面的准备命令。

    sudo bash install.sh prepare

该步骤可能通过 Ubuntu 软件源安装 OpenJDK 21，启动独立的 roam-public 服务，仅在 127.0.0.1:18090 监听。数据库放在 /var/lib/roam-public，首次为空。未配置角色口令时，管理操作关闭。原应用的用户数据、日志和真实口令不随包分发。此脚本仅用于首次安装，遇到同名服务或目录会停止。

| DNSPod 主机记录 | 类型 | 目标 | 用途 |
| --- | --- | --- | --- |
| @ | A | 香港公网 IPv4 | 漫游官网 |
| www 和 a | A | 香港公网 IPv4 | 保留旧路径和查询参数，跳转到官网 |
| time 和 trip | A | 香港公网 IPv4 | 时计研究所、山野周刊 |

核对冲突的 AAAA、CNAME 以及原有用途。每条记录单独设置，先记录旧值以便回滚。请保留与其他服务相关的域名和原站记录。确认以上五个域名解析正确后执行以下命令，用实际信息替换占位符。

    sudo bash install.sh publish /path/to/caddy /path/to/Caddyfile 网关服务名 本机公网IPv4 原网站主机名

网关脚本会检查已有 HTTPS 网站，备份配置，验证包含新站点的完整配置，然后重启一次网关，可能有短暂中断。原网站健康检查失败时恢复旧配置。应用数据库、其他虚拟主机及原站服务均不改写。原网站主机名使用 ASCII 格式。Caddy 需能读取 /opt/roam-public/public/，80 和 443 需可达。首次证书签发可能需要等待。

## 检查

- 通过 https://广告.site/ 进入发现页，搜索“手表”，应同时出现文章所在的主题站和广告。
- 从合作站入口开启个性化，分别打开两个合作站。调试时只看广告中心窗口的请求。合作站不接收中心的 Cookie 或用户历史。直接访问合作站时仅展示文章和相关图鉴入口。
- 在正式域名上执行 python tests/public-pages.py 核对站点地图和正文。另行检查根目录下的 robots.txt、sitemap.xml、旧域名跳转和原站。公开访问通过后再提交站点地图。
- 本地自动化验证可用测试端口启动发布包的 Tomcat，保持 HTTPS 代理语义，执行 python tests/public-pages.py http://127.0.0.1:18791/ad-v1/ 。浏览器测试需安装 playwright-core 并指定 CHROME_PATH，执行 node tests/public-sites.cjs 解压后的roam目录 http://127.0.0.1:18791 。测试仅在浏览器上下文中模拟域名，不验证公网 DNS 和证书。
