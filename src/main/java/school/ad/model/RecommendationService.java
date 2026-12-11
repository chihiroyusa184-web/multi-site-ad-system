package school.ad.model;

import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import school.ad.data.AdDao;
import school.ad.data.Catalog;

/** Model 层：按最近浏览类别出现次数选择广告。 */
public final class RecommendationService {
    private final Catalog catalog;
    private final AdDao dao;
    private final Map<String, AtomicInteger> cursors = new ConcurrentHashMap<>();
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
            Ad ad = choose(chosen);
            if (ad != null) return new Recommendation(ad,true,"根据你同意记录的近期浏览推荐");
        }
        Ad ad = choose(site.category());
        if (ad == null) ad = catalog.ads().get(0);
        return new Recommendation(ad,false,"根据当前页面主题推荐");
    }

    /** 同类别有多条素材时轮流展示，新增素材不需要修改推荐代码。 */
    private Ad choose(String category) {
        List<Ad> matches = catalog.ads().stream().filter(a -> a.category().equals(category)).toList();
        if (matches.isEmpty()) return null;
        int position = cursors.computeIfAbsent(category, key -> new AtomicInteger()).getAndIncrement();
        return matches.get(Math.floorMod(position, matches.size()));
    }
}
