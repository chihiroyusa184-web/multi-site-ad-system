package school.ad.data;

import com.google.gson.Gson;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import school.ad.model.Ad;
import school.ad.model.Site;

/** 只负责读取配置中的模拟站点与示例广告。 */
public class Catalog {
    private final List<Site> sites;
    private final List<Ad> ads;
    private record Seed(Site[] sites, Ad[] ads) {}
    public Catalog() {
        try (var stream = Catalog.class.getResourceAsStream("/catalog.json")) {
            if (stream == null) throw new IllegalStateException("缺少目录配置");
            Seed seed = new Gson().fromJson(new InputStreamReader(stream, StandardCharsets.UTF_8), Seed.class);
            sites = List.copyOf(Arrays.asList(seed.sites()));
            ads = List.copyOf(Arrays.asList(seed.ads()));
        } catch (Exception e) { throw new IllegalStateException("无法读取站点配置", e); }
    }
    public List<Site> sites() { return sites; }
    public List<Ad> ads() { return ads; }
    public Site site(String id) { return sites.stream().filter(s -> s.id().equals(id)).findFirst().orElse(null); }
    public Ad ad(String id) { return ads.stream().filter(a -> a.id().equals(id)).findFirst().orElse(null); }
    public Site.Article article(String siteId, String articleId) {
        Site site = site(siteId);
        if (site == null) return null;
        return site.articles().stream().filter(a -> a.id().equals(articleId)).findFirst().orElse(null);
    }
}
