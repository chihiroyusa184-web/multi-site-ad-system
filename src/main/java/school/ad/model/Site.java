package school.ad.model;

import java.util.List;

/** 一条配置驱动的模拟内容站点，所有站点仍处于同一真实域名。 */
public record Site(String id, String name, String category, String description,
                   String image, List<Article> articles) {
    public record Article(String id, String title, String summary, String category) {}
}
