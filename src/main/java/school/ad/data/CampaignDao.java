package school.ad.data;

import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import school.ad.model.Ad;
import school.ad.model.Campaign;

/** 投放计划和计费共用广告数据库，展示/点击数据从原有统计表汇总。 */
public final class CampaignDao {
    private final AdDao database;
    CampaignDao(AdDao database) { this.database = database; }

    static void createTable(Statement s) throws SQLException {
        s.execute("""
                CREATE TABLE IF NOT EXISTS campaigns (
                    id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL,
                    product_name TEXT NOT NULL, category TEXT NOT NULL, image TEXT NOT NULL,
                    budget INTEGER NOT NULL CHECK(budget>0),
                    spent INTEGER NOT NULL DEFAULT 0 CHECK(spent>=0 AND spent<=budget),
                    status TEXT NOT NULL DEFAULT 'pending'
                        CHECK(status IN ('pending','active','paused','rejected','exhausted')),
                    created_at INTEGER NOT NULL
                )
                """);
        s.execute("CREATE INDEX IF NOT EXISTS totals_ad_id ON ad_totals(ad_id)");
        s.execute("""
                CREATE TABLE IF NOT EXISTS charges(
                    id INTEGER PRIMARY KEY, campaign_id TEXT NOT NULL REFERENCES campaigns(id),
                    site_id TEXT NOT NULL, amount INTEGER NOT NULL, balance INTEGER NOT NULL,
                    charged_at INTEGER NOT NULL)
                """);
        s.execute("CREATE INDEX IF NOT EXISTS charges_campaign ON charges(campaign_id,id)");
    }

    public void submit(Campaign draft) throws SQLException {
        try (Connection c = database.open(); PreparedStatement s = c.prepareStatement("""
                INSERT INTO campaigns(id,title,description,product_name,category,image,budget,created_at)
                VALUES(?,?,?,?,?,?,?,?)
                """)) {
            s.setString(1,draft.id());
            s.setString(2,draft.title());
            s.setString(3,draft.description());
            s.setString(4,draft.productName());
            s.setString(5,draft.category());
            s.setString(6,draft.image());
            s.setInt(7,draft.budget());
            s.setLong(8,draft.createdAt());
            s.executeUpdate();
        }
    }

    public boolean change(String id, Campaign.Transition transition) throws SQLException {
        // 同时审核时，只有第一个请求能匹配原状态。
        try (Connection c = database.open(); PreparedStatement s = c.prepareStatement(
                "UPDATE campaigns SET status=? WHERE id=? AND status=? AND spent<budget")) {
            s.setString(1,transition.to());
            s.setString(2,id);
            s.setString(3,transition.from());
            return s.executeUpdate() == 1;
        }
    }

    /** 必须使用统计写入方的同一个事务，点击重试不会重复扣费，最后一元用完即停止。 */
    static boolean charge(Connection c, String id, String site, int clicks) throws SQLException {
        try (PreparedStatement s = c.prepareStatement("""
                UPDATE campaigns SET spent=spent+?,
                    status=CASE WHEN spent+? >= budget THEN 'exhausted' ELSE 'active' END
                WHERE id=? AND status='active' AND spent<budget
                """)) {
            s.setInt(1,clicks);
            s.setInt(2,clicks);
            s.setString(3,id);
            if (s.executeUpdate() != 1) return false;
        }
        if (clicks == 0) return true;
        // 曝光免费，去重后的一次点击扣 1 元。明细和扣费同时成功或同时回滚。
        try (PreparedStatement entry = c.prepareStatement("""
                INSERT INTO charges(campaign_id,site_id,amount,balance,charged_at)
                SELECT id,?,?,budget-spent,? FROM campaigns WHERE id=?
                """)) {
            entry.setString(1,site);
            entry.setInt(2,clicks);
            entry.setLong(3,System.currentTimeMillis());
            entry.setString(4,id);
            return entry.executeUpdate()==1;
        }
    }

    public record Charge(String siteId,int amount,int balance,long chargedAt) {}
    public List<Charge> charges(String id) throws SQLException {
        List<Charge> rows = new ArrayList<>();
        try (Connection c = database.open(); PreparedStatement s = c.prepareStatement(
                "SELECT site_id,amount,balance,charged_at FROM charges WHERE campaign_id=? ORDER BY id DESC LIMIT 50")) {
            s.setString(1,id);
            try (ResultSet r = s.executeQuery()) {
                while (r.next()) rows.add(new Charge(r.getString(1),r.getInt(2),r.getInt(3),r.getLong(4)));
            }
        }
        return rows;
    }

    public List<Campaign> all() throws SQLException { return list(null); }
    public Campaign find(String id) throws SQLException {
        List<Campaign> campaigns = list(id);
        return campaigns.isEmpty() ? null : campaigns.get(0);
    }

    private List<Campaign> list(String id) throws SQLException {
        String sql = """
                SELECT c.*,COALESCE(SUM(t.impressions),0) AS impressions,COALESCE(SUM(t.clicks),0) AS clicks
                FROM campaigns c LEFT JOIN ad_totals t ON c.id=t.ad_id
                """ + (id == null ? "" : " WHERE c.id=? ") + " GROUP BY c.id ORDER BY c.created_at DESC,c.id";
        List<Campaign> plans = new ArrayList<>();
        try (Connection c = database.open(); PreparedStatement s = c.prepareStatement(sql)) {
            if (id != null) s.setString(1,id);
            try (ResultSet r = s.executeQuery()) {
                while (r.next()) plans.add(new Campaign(r.getString("id"),r.getString("title"),
                        r.getString("description"),r.getString("product_name"),r.getString("category"),
                        r.getString("image"),r.getInt("budget"),r.getInt("spent"),
                        r.getInt("impressions"),r.getInt("clicks"),r.getString("status"),r.getLong("created_at")));
            }
        }
        return plans;
    }

    /** 已通过审核的详情页在投放暂停或预算用尽后依然可浏览。只有 active 参与推荐。 */
    public List<Ad> approvedAds(boolean onlyActive) throws SQLException {
        String condition = onlyActive ? "status='active' AND spent<budget" : "status IN ('active','paused','exhausted')";
        List<Ad> ads = new ArrayList<>();
        try (Connection c = database.open(); PreparedStatement s = c.prepareStatement(
                "SELECT id,title,category,description,product_name,image FROM campaigns WHERE " + condition +
                " ORDER BY created_at DESC,id"); ResultSet r = s.executeQuery()) {
            while (r.next()) ads.add(new Ad(r.getString(1),r.getString(2),r.getString(3),
                    r.getString(4),r.getString(5),r.getString(6),null,null));
        }
        return ads;
    }

    public Ad approvedAd(String id) throws SQLException {
        Campaign campaign = find(id);
        if (campaign == null || campaign.status().equals("pending") || campaign.status().equals("rejected")) return null;
        return campaign.asAd();
    }
}
