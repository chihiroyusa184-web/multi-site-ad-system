package school.ad.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;

/** 后台角色只从服务器 Session 读取，与浏览兴趣 Cookie 分开。 */
final class ConsoleSession {
    static final String ADMIN = "admin";
    static final String ADVERTISER = "advertiser";
    static final String GUEST = "guest";
    private static final String KEY = "ad.console.role";
    private static final Set<String> LOOPBACK = Set.of("127.0.0.1", "localhost", "::1", "[::1]", "0:0:0:0:0:0:0:1");
    private static final String ADMIN_PASSWORD = System.getenv("ADV1_ADMIN_PASSWORD");
    private static final String ADVERTISER_PASSWORD = System.getenv("ADV1_ADVERTISER_PASSWORD");

    // 仅本地启动器开启。生产 WAR 默认关闭，即使反向代理与 Tomcat 在同一台服务器。
    static boolean demo(HttpServletRequest req) {
        return Boolean.getBoolean("adv1.localDemo") && !req.isSecure()
                && LOOPBACK.contains(req.getRemoteAddr()) && LOOPBACK.contains(req.getServerName())
                && req.getHeader("Forwarded") == null && req.getHeader("X-Forwarded-For") == null
                && req.getHeader("X-Forwarded-Host") == null && req.getHeader("X-Forwarded-Proto") == null
                && req.getHeader("X-Real-IP") == null;
    }

    static boolean readOnly(HttpServletRequest req) {
        if (demo(req)) return false;
        return !req.isSecure() || ADMIN_PASSWORD == null || ADMIN_PASSWORD.isBlank()
                || ADVERTISER_PASSWORD == null || ADVERTISER_PASSWORD.isBlank()
                || ADMIN_PASSWORD.equals(ADVERTISER_PASSWORD);
    }

    static String role(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        if (session == null || readOnly(req)) return GUEST;
        if (session.getAttribute(KEY) instanceof String role
                && Boolean.valueOf(demo(req)).equals(session.getAttribute(KEY + ".local"))) return role;
        return GUEST;
    }

    static boolean login(HttpServletRequest req, String role, String password) {
        if (readOnly(req) || (!ADMIN.equals(role) && !ADVERTISER.equals(role))) return false;
        String expected = ADMIN.equals(role) ? ADMIN_PASSWORD : ADVERTISER_PASSWORD;
        if (!demo(req) && !MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                password.getBytes(StandardCharsets.UTF_8))) return false;
        HttpSession session = req.getSession();
        req.changeSessionId();
        session.setMaxInactiveInterval(30 * 60);
        session.setAttribute(KEY, role);
        session.setAttribute(KEY + ".local",demo(req));
        return true;
    }
    static void logout(HttpServletRequest req) {
        HttpSession session = req.getSession(false);
        if (session != null) session.invalidate();
    }
}
