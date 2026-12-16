package school.ad.controller;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.HttpFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;

/** 只记录操作类型和结果。控制台不输出用户、IP、广告编号、请求体、查询参数或 Cookie。 */
@WebFilter("/api/*")
public final class OperationLogFilter extends HttpFilter {
    private static final Set<String> ROUTES = Set.of("sites", "ads", "consent", "profile", "recommend",
            "stats", "behavior", "feedback", "impressions", "clicks", "session", "console", "campaigns", "charges");

    @Override protected void doFilter(HttpServletRequest request, HttpServletResponse response,
                                      FilterChain chain) throws IOException, ServletException {
        long start = System.nanoTime();
        int status = 500;
        try {
            chain.doFilter(request,response);
            status = response.getStatus();
        } finally {
            String path = request.getPathInfo();
            String[] parts = path == null ? new String[0] : path.split("/");
            String route = parts.length > 1 && ROUTES.contains(parts[1]) ? parts[1] : "other";
            if (parts.length > 2) route += "/{id}";
            String method = switch (request.getMethod()) {
                case "GET", "POST", "DELETE", "PUT", "PATCH", "HEAD", "OPTIONS" -> request.getMethod();
                default -> "OTHER";
            };
            System.out.printf("%s /api/%s %d %dms%n",method,route,status,(System.nanoTime()-start)/1_000_000);
        }
    }
}
