package school.ad.data;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import school.ad.model.Stats;

/** Data 层：数据库读写统一放在 DAO，不把 SQL 写进 Servlet。 */
public final class AdDao {
    private final String url;
    public record Event(String siteId, String articleId, String category, long createdAt) {}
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
            }
        } catch (Exception e) { throw new IllegalStateException("数据库初始化失败", e); }
    }
    private Connection open() throws SQLException {
        Connection c = DriverManager.getConnection(url);
        try (Statement s = c.createStatement()) {
            s.execute("PRAGMA foreign_keys=ON");
            s.execute("PRAGMA busy_timeout=5000");
        }
        return c;
    }
    public synchronized void enable(String id) throws SQLException {
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("INSERT OR IGNORE INTO visitors(id,consented_at) VALUES (?,?)")) {
            s.setString(1,id); s.setLong(2,System.currentTimeMillis()); s.executeUpdate();
        }
    }
    public synchronized boolean enabled(String id) throws SQLException {
        if (id == null) return false;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT 1 FROM visitors WHERE id=?")) {
            s.setString(1,id); try (ResultSet r = s.executeQuery()) { return r.next(); }
        }
    }
    public synchronized void disable(String id) throws SQLException {
        if (id == null) return;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("DELETE FROM visitors WHERE id=?")) {
            s.setString(1,id); s.executeUpdate();
        }
    }
    public synchronized boolean record(String visitor, String site, String article, String category) throws SQLException {
        if (visitor == null) return false;
        try (Connection c = open()) {
            c.setAutoCommit(false);
            try {
                try (PreparedStatement exists = c.prepareStatement("SELECT 1 FROM visitors WHERE id=?")) {
                    exists.setString(1,visitor); try (ResultSet r=exists.executeQuery()) { if (!r.next()) { c.rollback(); return false; } }
                }
                try (PreparedStatement s = c.prepareStatement("INSERT INTO behavior_events(visitor_id,site_id,article_id,category,created_at) VALUES(?,?,?,?,?)")) {
                    s.setString(1,visitor); s.setString(2,site); s.setString(3,article); s.setString(4,category); s.setLong(5,System.currentTimeMillis()); s.executeUpdate();
                }
                // 每位访客保留最多 100 条，并清理 30 天以前的行为。
                try (PreparedStatement s = c.prepareStatement("DELETE FROM behavior_events WHERE created_at<? OR (visitor_id=? AND id NOT IN (SELECT id FROM behavior_events WHERE visitor_id=? ORDER BY id DESC LIMIT 100))")) {
                    s.setLong(1,System.currentTimeMillis()-30L*24*3600*1000); s.setString(2,visitor); s.setString(3,visitor); s.executeUpdate();
                }
                c.commit(); return true;
            } catch (SQLException e) { c.rollback(); throw e; }
        }
    }
    public synchronized List<Event> recent(String visitor) throws SQLException {
        List<Event> result = new ArrayList<>();
        if (visitor == null) return result;
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT site_id,article_id,category,created_at FROM behavior_events WHERE visitor_id=? AND created_at>? ORDER BY id DESC LIMIT 20")) {
            s.setString(1,visitor); s.setLong(2,System.currentTimeMillis()-30L*24*3600*1000);
            try (ResultSet r=s.executeQuery()) { while(r.next()) result.add(new Event(r.getString(1),r.getString(2),r.getString(3),r.getLong(4))); }
        }
        return result;
    }
    public synchronized void count(String site, String ad, boolean click) throws SQLException {
        String column = click ? "clicks" : "impressions";
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("INSERT INTO ad_totals(site_id,ad_id,"+column+") VALUES(?,?,1) ON CONFLICT(site_id,ad_id) DO UPDATE SET "+column+"="+column+"+1")) {
            s.setString(1,site); s.setString(2,ad); s.executeUpdate();
        }
    }
    public synchronized List<Stats> stats() throws SQLException {
        List<Stats> result = new ArrayList<>();
        try (Connection c = open(); PreparedStatement s = c.prepareStatement("SELECT site_id,ad_id,impressions,clicks FROM ad_totals ORDER BY site_id,ad_id"); ResultSet r=s.executeQuery()) {
            while(r.next()) result.add(new Stats(r.getString(1),r.getString(2),r.getInt(3),r.getInt(4)));
        }
        return result;
    }
}
