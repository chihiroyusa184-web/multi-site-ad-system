package school.ad.data;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import school.ad.model.Stats;

/** Data 层：数据库读写统一放在 DAO，不把 SQL 写进 Servlet。 */
public final class AdDao {
    private final String url;
    private final CampaignDao campaigns = new CampaignDao(this);
    public CampaignDao campaigns() { return campaigns; }
    private static final ZoneId BEIJING = ZoneId.of("Asia/Shanghai");
    private static final long RETENTION = 30L * 24 * 3600 * 1000;
    public record Event(String siteId, String articleId, String category, long createdAt) {}
    public record Day(String date, int impressions, int clicks) {}
    public AdDao() {
        try {
            Class.forName("org.sqlite.JDBC");
            String configured = System.getProperty("adv1.data", "").trim();
            Path dir = configured.isEmpty() ? Path.of(System.getProperty("user.home"), ".cross-ad-v1") : Path.of(configured);
            Files.createDirectories(dir);
            url = "jdbc:sqlite:" + dir.toAbsolutePath().resolve("adv1.sqlite");
            try (Connection c = open(); Statement s = c.createStatement()) {
                s.execute("CREATE TABLE IF NOT EXISTS visitors (id TEXT PRIMARY KEY, consented_at INTEGER NOT NULL)");
                s.execute("CREATE TABLE IF NOT EXISTS behavior_events (id INTEGER PRIMARY KEY, visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE, site_id TEXT NOT NULL, article_id TEXT NOT NULL, category TEXT NOT NULL, created_at INTEGER NOT NULL)");
                s.execute("CREATE INDEX IF NOT EXISTS behavior_visitor_time ON behavior_events(visitor_id, created_at DESC)");
                s.execute("CREATE TABLE IF NOT EXISTS ad_totals (site_id TEXT NOT NULL, ad_id TEXT NOT NULL, impressions INTEGER NOT NULL DEFAULT 0, clicks INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(site_id,ad_id))");
                s.execute("CREATE TABLE IF NOT EXISTS hidden_ads (visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE, ad_id TEXT NOT NULL, PRIMARY KEY(visitor_id, ad_id))");
                // 每日汇总与展示去重表都不保存访客信息。原有总数保留，不猜测旧数据的发生日期。
                s.execute("CREATE TABLE IF NOT EXISTS ad_daily (date TEXT PRIMARY KEY, impressions INTEGER NOT NULL, clicks INTEGER NOT NULL)");
                s.execute("CREATE TABLE IF NOT EXISTS ad_events (event_id TEXT PRIMARY KEY, site_id TEXT NOT NULL, ad_id TEXT NOT NULL, date TEXT NOT NULL, clicked INTEGER NOT NULL)");
                s.execute("CREATE INDEX IF NOT EXISTS ad_event_date ON ad_events(date)");
                CampaignDao.createTable(s);
                s.executeUpdate("DELETE FROM visitors WHERE consented_at < " + (System.currentTimeMillis() - RETENTION));
            }
        } catch (Exception e) { throw new IllegalStateException("数据库初始化失败", e); }
    }
    Connection open() throws SQLException {
        Connection c = DriverManager.getConnection(url);
        try (Statement s = c.createStatement()) {
            s.execute("PRAGMA foreign_keys=ON");
            s.execute("PRAGMA busy_timeout=5000");
        }
        return c;
    }
    public synchronized void enable(String id) throws SQLException {
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("INSERT INTO visitors(id,consented_at) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET consented_at=excluded.consented_at")) {
            s.setString(1,id); s.setLong(2,System.currentTimeMillis()); s.executeUpdate();
        }
    }
    public synchronized boolean enabled(String id) throws SQLException {
        if (id == null) return false;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT 1 FROM visitors WHERE id=? AND consented_at>=?")) {
            s.setString(1,id); s.setLong(2,System.currentTimeMillis() - RETENTION);
            try (ResultSet r = s.executeQuery()) { return r.next(); }
        }
    }
    public synchronized void disable(String id) throws SQLException {
        if (id == null) return;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("DELETE FROM visitors WHERE id=?")) {
            s.setString(1,id); s.executeUpdate();
        }
    }
    public synchronized List<String> hidden(String visitor) throws SQLException {
        if (visitor == null) return List.of();
        List<String> result = new ArrayList<>();
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT ad_id FROM hidden_ads WHERE visitor_id=? ORDER BY ad_id")) {
            s.setString(1,visitor);
            try (ResultSet r = s.executeQuery()) { while (r.next()) result.add(r.getString(1)); }
        }
        return result;
    }
    /** 传入广告编号表示隐藏；传入 null 恢复全部广告，不影响阅读记录。 */
    public synchronized boolean feedback(String visitor, String adId) throws SQLException {
        if (!enabled(visitor)) return false;
        String query = adId == null ? "DELETE FROM hidden_ads WHERE visitor_id=?"
                : "INSERT OR IGNORE INTO hidden_ads(visitor_id,ad_id) VALUES (?,?)";
        try (Connection c = open(); PreparedStatement s = c.prepareStatement(query)) {
            s.setString(1,visitor);
            if (adId != null) s.setString(2,adId);
            s.executeUpdate();
        }
        return true;
    }
    public synchronized boolean record(String visitor, String site, String article, String category) throws SQLException {
        if (visitor == null) return false;
        try (Connection c = open()) {
            c.setAutoCommit(false);
            try {
                try (PreparedStatement exists = c.prepareStatement("SELECT 1 FROM visitors WHERE id=? AND consented_at>=?")) {
                    exists.setString(1,visitor); exists.setLong(2,System.currentTimeMillis() - RETENTION);
                    try (ResultSet r=exists.executeQuery()) { if (!r.next()) { c.rollback(); return false; } }
                }
                // 重读同一篇文章，只将它移到最近阅读，不让刷新次数挤掉其他内容。
                try (PreparedStatement s = c.prepareStatement("DELETE FROM behavior_events WHERE visitor_id=? AND site_id=? AND article_id=?")) {
                    s.setString(1,visitor); s.setString(2,site); s.setString(3,article); s.executeUpdate();
                }
                try (PreparedStatement s = c.prepareStatement("INSERT INTO behavior_events(visitor_id,site_id,article_id,category,created_at) VALUES(?,?,?,?,?)")) {
                    s.setString(1,visitor); s.setString(2,site); s.setString(3,article); s.setString(4,category); s.setLong(5,System.currentTimeMillis()); s.executeUpdate();
                }
                // 每位访客保留最多 100 条，并清理 30 天以前的行为。
                try (PreparedStatement s = c.prepareStatement("DELETE FROM behavior_events WHERE created_at<? OR (visitor_id=? AND id NOT IN (SELECT id FROM behavior_events WHERE visitor_id=? ORDER BY id DESC LIMIT 100))")) {
                    s.setLong(1,System.currentTimeMillis() - RETENTION); s.setString(2,visitor); s.setString(3,visitor); s.executeUpdate();
                }
                c.commit(); return true;
            } catch (SQLException e) { c.rollback(); throw e; }
        }
    }
    public synchronized List<Event> recent(String visitor) throws SQLException {
        List<Event> result = new ArrayList<>();
        if (visitor == null) return result;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("""
                SELECT site_id,article_id,category,created_at FROM behavior_events WHERE id IN (
                    SELECT MAX(id) FROM behavior_events WHERE visitor_id=? AND created_at>? GROUP BY site_id,article_id
                ) ORDER BY id DESC LIMIT 20
                """)) {
            s.setString(1,visitor); s.setLong(2,System.currentTimeMillis() - RETENTION);
            try (ResultSet r=s.executeQuery()) { while(r.next()) result.add(new Event(r.getString(1),r.getString(2),r.getString(3),r.getLong(4))); }
        }
        return result;
    }
    public void count(String site, String ad, boolean click) throws SQLException {
        count(site,ad,click,null);
    }
    /** 先到的点击也证明素材已曝光。两次请求使用相同 eventId，重试不会重复计数。 */
    public synchronized boolean count(String site, String ad, boolean click, String eventId) throws SQLException {
        boolean campaign = ad.startsWith(school.ad.model.Campaign.PREFIX);
        if (campaign && eventId == null) return false;
        LocalDate today = LocalDate.now(BEIJING);
        try (Connection c = open()) {
            c.setAutoCommit(false);
            try {
                int impressions = click ? 0 : 1;
                int clicks = click ? 1 : 0;
                if (eventId != null) {
                    try (PreparedStatement s = c.prepareStatement("DELETE FROM ad_events WHERE date<? AND ad_id NOT LIKE 'campaign-%'")) {
                        s.setString(1,today.minusDays(6).toString()); s.executeUpdate();
                    }
                    try (PreparedStatement s = c.prepareStatement("INSERT OR IGNORE INTO ad_events(event_id,site_id,ad_id,date,clicked) VALUES (?,?,?,?,0)")) {
                        s.setString(1,eventId); s.setString(2,site); s.setString(3,ad); s.setString(4,today.toString());
                        impressions = s.executeUpdate();
                    }
                    if (click) {
                        try (PreparedStatement s = c.prepareStatement("UPDATE ad_events SET clicked=1 WHERE event_id=? AND site_id=? AND ad_id=? AND clicked=0")) {
                            s.setString(1,eventId); s.setString(2,site); s.setString(3,ad);
                            clicks = s.executeUpdate();
                        }
                    }
                }
                if (impressions + clicks > 0) {
                    if (campaign && !CampaignDao.charge(c,ad,site,clicks)) {
                        c.rollback();
                        return false;
                    }
                    String increment = " DO UPDATE SET impressions=impressions+excluded.impressions, clicks=clicks+excluded.clicks";
                    try (PreparedStatement s = c.prepareStatement("INSERT INTO ad_totals(site_id,ad_id,impressions,clicks) VALUES(?,?,?,?) ON CONFLICT(site_id,ad_id)" + increment)) {
                        s.setString(1,site); s.setString(2,ad); s.setInt(3,impressions); s.setInt(4,clicks); s.executeUpdate();
                    }
                    try (PreparedStatement s = c.prepareStatement("INSERT INTO ad_daily(date,impressions,clicks) VALUES(?,?,?) ON CONFLICT(date)" + increment)) {
                        s.setString(1,today.toString()); s.setInt(2,impressions); s.setInt(3,clicks); s.executeUpdate();
                    }
                }
                c.commit();
                return true;
            } catch (SQLException e) { c.rollback(); throw e; }
        }
    }
    public synchronized List<Day> daily() throws SQLException {
        LocalDate today = LocalDate.now(BEIJING);
        var days = new HashMap<String,Day>();
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT date,impressions,clicks FROM ad_daily WHERE date>=?")) {
            s.setString(1,today.minusDays(6).toString());
            try (ResultSet r = s.executeQuery()) {
                while (r.next()) days.put(r.getString(1), new Day(r.getString(1),r.getInt(2),r.getInt(3)));
            }
        }
        return today.minusDays(6).datesUntil(today.plusDays(1)).map(LocalDate::toString)
                .map(date -> days.getOrDefault(date,new Day(date,0,0))).toList();
    }
    public synchronized List<Stats> stats() throws SQLException {
        List<Stats> result = new ArrayList<>();
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT site_id,ad_id,impressions,clicks FROM ad_totals ORDER BY site_id,ad_id"); ResultSet r=s.executeQuery()) {
            while(r.next()) result.add(new Stats(r.getString(1),r.getString(2),r.getInt(3),r.getInt(4)));
        }
        return result;
    }
}
