# 漫游网络 · 多站点广告系统

Java Web 课程项目初版：[访问演示](https://a.xn--4rr70v.site/ad-v1/)。项目以 24 个由同一平台托管的主题站点演示：用户同意记录后，广告中心根据近期浏览类别推荐广告。未同意时按当前站点主题推荐；撤回时删除该用户关联的浏览记录。

本项目是课堂演示：主题站点是同域名下的模拟站，不代表 24 个独立域名或真实合作网站；推荐使用简单规则；站点和广告由配置文件提供，没有广告管理后台；统计为匿名汇总且未做防刷。域名尚未备案，网络访问可能受影响；搜索引擎是否收录尚未验证。

## 四层结构

| 层 | 位置 | 作用 |
| --- | --- | --- |
| View | `src/main/webapp/` | 页面、样式、发送 HTTP 请求 |
| Controller | `src/main/java/school/ad/controller/` | Servlet 接收请求并返回 JSON |
| Model | `src/main/java/school/ad/model/` | 广告与站点模型、推荐规则 |
| Data | `src/main/java/school/ad/data/` | 数据读写与配置加载 |

`src/main/resources/catalog.json` 定义示例站点、内容与广告。SQLite 保存授权、浏览行为和展示/点击汇总；数据库目录可以通过 JVM 参数 `-Dadv1.data=目录` 指定，默认在当前用户目录下 `.cross-ad-v1/`。数据库与实际运行数据不会提交到仓库。

## 构建与运行

需要 JDK 17 或更新版本、Maven 和 Tomcat 11。用 IDEA 的 **File → Open** 打开包含 `pom.xml` 的项目文件夹，导入 Maven 后执行：

```sh
mvn clean package
```

把生成的 `target/ad-v1.war` 部署到 Tomcat 11，然后访问 `http://localhost:8080/ad-v1/`。服务器反向代理、HTTPS 和数据库路径按实际环境配置，参考 `deploy/部署说明.md`。不应提交真实凭据或数据库文件。

项目包含在原作者电脑配置的 IDEA 运行项和 Windows 启动脚本；它们依赖该电脑的 Python、JDK、Tomcat 与 Maven 位置，并非通用配置。换电脑运行时请按照本机路径调整，或按上面的标准方式部署。

操作和课堂演示见 [初版说明](看这里-初版说明.md)。搜索相关限制见 [搜索引擎说明](搜索引擎说明.md)。
