# 漫游 ROAM · 多站点广告推荐与投放

Java Web 期末项目 v2.1.0。用广告商提交、管理员审核、读者浏览、投放计费串起一次完整演示。见 [期末演示说明](期末演示.md)。

计划使用的官网入口　[发现页](https://xn--4rr70v.site/ad-v1/) · [互动腕表](https://xn--4rr70v.site/ad-v1/ad.html?id=ad-watch) · [投放看板](https://xn--4rr70v.site/ad-v1/stats.html)

![漫游首页](docs/discovery.jpg)

## 演示范围

- 47 个主题站，141 篇短文，35 类共 70 个示例广告。每条广告有独立详情地址。内容和素材由 src/main/resources/catalog.json 提供，广告商创建的计划另存 SQLite。
- 合作站入口在本机打开两个不同来源的内容窗口，time.localhost 和 trip.localhost 由同一个 Tomcat 托管。官网配置为 time.广告.site 和 trip.广告.site 两个合作站。推荐由中心处理，合作站不接收 Cookie 值或个人阅读历史。
- 默认仅做页面主题推荐。访客同意后，最近 30 天内最多 20 篇不同文章参与打分。每往后一个位置分数乘 0.85，每过一周减半。重复阅读只更新顺序。收藏保存在浏览器本地。撤回后删除个人记录和隐藏偏好，匿名统计保留。
- 每个有效投放点击模拟扣 1 元。一次展示最多扣一次，扣至零自动停止。只有已审核的广告计划参与扣费。这里采用事件去重，不提供真实广告反作弊、商业结算或第三方联盟接入。演示版各有一个广告商和管理员角色，尚未支持多商户隔离。

## 四层结构

| 分层 | 对应位置 |
|---|---|
| View | src/main/webapp 下的 HTML、CSS、app.js、partner.js 和 studio |
| Controller | controller 下的 ApiServlet、ConsoleSession、OperationLogFilter 和 PageMetadataFilter |
| Model | model 下的 RecommendationService、Campaign、Site 和 Ad |
| Data | data 下的 AdDao、CampaignDao 和 Catalog |

## 构建与环境

要求 JDK 17+、Tomcat 11、Maven 3.9。标准部署执行 mvn clean package，部署 target/ad-v1.war，上下文为 /ad-v1。数据库路径由 JVM 参数 -Dadv1.data 指定，默认在用户目录的 .cross-ad-v1。项目自带的 IDEA 运行配置和启动脚本针对原作者 Windows 环境，依赖本地 Python 3、Maven、Tomcat 和 JDK，可用 ADV1_MAVEN_CMD、ADV1_TOMCAT_HOME 和 ADV1_JAVA_HOME 调整路径。

local/start.py 仅监听 127.0.0.1:8190，使用项目 data/adv1.sqlite，允许在本机切换演示身份。服务器默认只读，若需开放审核，必须使用 HTTPS，并由部署者在服务环境配置两个不同的角色口令 ADV1_ADMIN_PASSWORD 与 ADV1_ADVERTISER_PASSWORD。禁止在线上启用本机演示标记。官网部署见 [香港官网与合作站](deploy/public/README.md)，原服务器的配置见 [旧站说明](deploy/部署说明.md)。公开网址的可访问性及搜索引擎收录取决于网络和域名接入状态。

## 自检

先用 Maven 拉取依赖。Windows PowerShell 下可运行 tests/engine/check.ps1 和 tests/engine/http.ps1。测试使用独立临时 SQLite 和临时 Tomcat，不改演示数据库。覆盖兴趣排序、撤回、曝光去重、权限、审核、暂停、余额与并发扣费。

照片和图标来源见 [素材说明](src/main/webapp/assets/SOURCES.md)。本地打包的 Three.js 授权见 [许可](src/main/webapp/studio/THREE-LICENSE.txt)。
