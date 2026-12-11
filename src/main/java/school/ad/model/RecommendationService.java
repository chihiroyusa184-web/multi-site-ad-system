package school.ad.model;

import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import school.ad.data.AdDao;
import school.ad.data.Catalog;

/** Model 层：按最近浏览类别出现次数选择广告。 */
public final class RecommendationService {
    private final Catalog catalog;
    private final AdDao dao;
    public record Recommendation(Ad ad, boolean personalized, String reason) {}
    public RecommendationService(Catalog catalog, AdDao dao) { this.catalog=catalog; this.dao=dao; }
    public Recommendation recommend(String visitor, Site site) throws SQLException {
        var events = dao.recent(visitor);
        if (visitor != null && dao.enabled(visitor) && !events.isEmpty()) {
            Map<String,Integer> counts = new HashMap<>();
            for (var event: events) counts.merge(event.category(),1,Integer::sum);
            // 遍历由近到远，同分时保留最近的兴趣。
            String best = null; int score = -1;
            for (var event: events) if (counts.get(event.category()) > score) { best=event.category(); score=counts.get(best); }
            final String chosen = best;
            Ad ad = catalog.ads().stream().filter(a -> a.category().equals(chosen)).findFirst().orElse(null);
            if (ad != null) return new Recommendation(ad,true,"根据你同意记录的近期浏览推荐");
        }
        Ad ad = catalog.ads().stream().filter(a -> a.category().equals(site.category())).findFirst().orElse(catalog.ads().get(0));
        return new Recommendation(ad,false,"根据当前页面主题推荐");
    }
}
