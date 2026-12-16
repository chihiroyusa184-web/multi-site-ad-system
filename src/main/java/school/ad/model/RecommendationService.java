package school.ad.model;

import java.sql.SQLException;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import school.ad.data.AdDao;
import school.ad.data.Catalog;

/** Model 层：根据已授权的阅读兴趣和当前站点主题选择广告。 */
public final class RecommendationService {
    private final Catalog catalog;
    private final AdDao dao;
    private final Map<String, AtomicInteger> cursors = new ConcurrentHashMap<>();
    public record Recommendation(Ad ad, boolean personalized, String reason) {}
    public record Interest(String category, int score, int count) {}
    public record Profile(boolean enabled, List<AdDao.Event> history, List<Interest> interests, List<String> hidden) {}
    public RecommendationService(Catalog catalog, AdDao dao) { this.catalog=catalog; this.dao=dao; }
    public Profile profile(String visitor) throws SQLException {
        if (!dao.enabled(visitor)) return new Profile(false,List.of(),List.of(),List.of());
        var history = dao.recent(visitor);
        return new Profile(true,history,rank(history,System.currentTimeMillis()),dao.hidden(visitor));
    }

    /** DAO 已按文章去重并从新到旧排序。每往后一个位置乘 0.85，每过一周权重减半。 */
    static List<Interest> rank(List<AdDao.Event> history, long now) {
        Map<String,Interest> scores = new LinkedHashMap<>();
        int rank = 0;
        for (var article : history) {
            double weeks = Math.max(0L,now-article.createdAt()) / 604800000.0;
            int score = Math.max(1,(int)Math.round(100 * Math.pow(0.85,rank++) * Math.pow(0.5,weeks)));
            String category = article.category();
            Interest previous = scores.getOrDefault(category,new Interest(category,0,0));
            scores.put(category,new Interest(category,score+previous.score(),previous.count()+1));
        }
        // 稳定排序，同分时最近读到的类别优先。
        return scores.values().stream().sorted(Comparator.comparingInt(Interest::score).reversed()).toList();
    }

    public Recommendation recommend(String visitor, Site site) throws SQLException {
        return recommend(visitor,site,null);
    }
    public Recommendation recommend(String visitor, Site site, String exclude) throws SQLException {
        Profile profile = profile(visitor);
        Set<String> hidden = Set.copyOf(profile.hidden());
        List<Ad> available = Stream.concat(dao.campaigns().approvedAds(true).stream(),catalog.ads().stream())
                .filter(ad -> !hidden.contains(ad.id()) && !ad.id().equals(exclude)).toList();
        for (Interest interest : profile.interests()) {
            Ad ad = choose(available,interest.category());
            if (ad != null) return new Recommendation(ad,true,
                    "你最近阅读了 " + interest.count() + " 篇与「" + interest.category() + "」相关的文章");
        }
        if (site == null) {
            // 首页不是内容站，不写入阅读兴趣。没有个性化候选时先展示腕表专题。
            Ad featured = catalog.ad("ad-watch");
            String category = featured == null ? "手表" : featured.category();
            Ad hero = choose(available,category,true);
            if (hero != null) return new Recommendation(hero,false,"首页精选 · " + category);
        } else {
            Ad contextual = choose(available,site.category());
            if (contextual != null) return new Recommendation(contextual,false,"当前站点的主题是「" + site.category() + "」");
        }
        Ad other = choose(available,null);
        return new Recommendation(other,false,other == null ? "暂无可展示的广告，可在偏好设置中恢复" : "探索其他主题的广告");
    }

    /** 同类别有多条素材时轮流展示，新增素材不需要修改推荐代码。 */
    private Ad choose(List<Ad> available, String category) {
        return choose(available,category,false);
    }
    private Ad choose(List<Ad> available, String category, boolean home) {
        List<Ad> matches = category == null ? available : available.stream().filter(a -> a.category().equals(category)).toList();
        if (matches.isEmpty()) return null;
        List<Ad> sponsored = matches.stream().filter(ad -> ad.id().startsWith(Campaign.PREFIX)).toList();
        if (!sponsored.isEmpty()) matches = sponsored;
        else if (home) for (Ad ad : matches) if ("ad-watch".equals(ad.id())) return ad;
        int position = cursors.computeIfAbsent(category == null ? "*" : category, key -> new AtomicInteger()).getAndIncrement();
        return matches.get(Math.floorMod(position, matches.size()));
    }
}
