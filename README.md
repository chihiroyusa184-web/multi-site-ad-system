# 漫游 ROAM · 多站点广告推荐与投放

Java Web 期末项目 v2.4。香港主站独立提供完整推荐和课堂演示，上海可选接入。见 [期末演示说明](期末演示.md)。

官网入口　[发现页](https://xn--4rr70v.site/ad-v1/) · [合作站](https://xn--4rr70v.site/ad-v1/partners.html) · [仅用香港](https://xn--4rr70v.site/ad-v1/partners.html?mode=hk) · [上海山野周刊](https://www.xn--fhqu4y0g6tq9c015c.com/)

![漫游首页](docs/discovery.jpg)

## 演示范围

- 47 个主题站，141 篇短文，35 类共 71 条内置广告。每条广告有独立详情地址。内容和素材由 src/main/resources/catalog.json 提供，广告商创建的计划另存 SQLite。
- “修好 · 校园设施服务”是水电维修类广告。首页停留 4 秒后展示弹窗，同一标签页会话最多自动展示一次。点“前往修好”打开外部课程演示网站。详情页可反复预览弹窗，预览不计入统计。站内只统计曝光与点击，不获取对方网站上的报修内容。
- 官网的时计研究所由香港提供，山野周刊优先从上海加载。4.5 秒未收到有效连接消息，自动改用香港副本。勾选“仅用香港”可完全跳过上海。双方用 postMessage 核对窗口、来源和站点。上海不接收香港的 Cookie 或阅读历史。IDEA 本地保留双窗口演示。
- 默认仅做页面主题推荐。访客同意后，最近 30 天内最多 20 篇不同文章参与打分。每往后一个位置分数乘 0.85，每过一周减半。重复阅读只更新顺序。收藏保存在浏览器本地。撤回后删除个人记录和隐藏偏好，匿名统计保留。
- 合作站的内置素材使用独立的课堂余额，每个 Session 初始 20 元，点击一次扣 1 元，同次展示不重复扣费，余额可重置。已审核的投放计划继续使用 SQLite 中自己的预算与账单。没有真实付款。

## 四层结构

| 分层 | 对应位置 |
|---|---|
| View | src/main/webapp 下的 HTML、CSS、app.js、network.js、partner.js 和 studio |
| Controller | controller 下的 ApiServlet、ConsoleSession、OperationLogFilter 和 PageMetadataFilter |
| Model | model 下的 RecommendationService、DemoWallet、Campaign、Site 和 Ad |
| Data | data 下的 AdDao、CampaignDao 和 Catalog |

## 构建与环境

要求 JDK 17+、Tomcat 11、Maven 3.9。标准部署执行 mvn clean package，部署 target/ad-v1.war，上下文为 /ad-v1。数据库路径由 JVM 参数 -Dadv1.data 指定，默认在用户目录的 .cross-ad-v1。项目自带的 IDEA 运行配置和启动脚本针对原作者 Windows 环境，依赖本地 Python 3、Maven、Tomcat 和 JDK，可用 ADV1_MAVEN_CMD、ADV1_TOMCAT_HOME 和 ADV1_JAVA_HOME 调整路径。

local/start.py 仅监听 127.0.0.1:8190，使用项目 data/adv1.sqlite，允许在本机切换演示身份。服务器默认只读，若需开放审核，必须使用 HTTPS，并由部署者在服务环境配置两个不同的角色口令 ADV1_ADMIN_PASSWORD 与 ADV1_ADVERTISER_PASSWORD。禁止在线上启用本机演示标记。官网部署见 [香港官网与合作站](deploy/public/README.md)，原服务器的配置见 [旧站说明](deploy/部署说明.md)。公开网址的可访问性及搜索引擎收录取决于网络和域名接入状态。

## 自检

先用 Maven 拉取依赖。Windows PowerShell 下可运行 tests/engine/check.ps1 和 tests/engine/http.ps1。测试使用独立临时 SQLite 和临时 Tomcat，不改演示数据库。覆盖兴趣排序、撤回、曝光去重、权限、审核、暂停、余额与并发扣费。

照片和图标来源见 [素材说明](src/main/webapp/assets/SOURCES.md)。本地打包的 Three.js 授权见 [许可](src/main/webapp/studio/THREE-LICENSE.txt)。
