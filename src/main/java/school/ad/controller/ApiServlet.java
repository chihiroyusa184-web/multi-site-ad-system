package school.ad.controller;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import jakarta.servlet.ServletException;
import jakarta.servlet.annotation.WebServlet;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import school.ad.data.AdDao;
import school.ad.data.Catalog;
import school.ad.model.Ad;
import school.ad.model.Campaign;
import school.ad.model.DemoWallet;
import school.ad.model.RecommendationService;

/** Controller 层：接收 HTTP 请求，调用 Model 与 Data，然后返回 JSON。 */
@WebServlet("/api/*")
public final class ApiServlet extends HttpServlet {
    private static final String COOKIE = "AD_DEMO_VISITOR";
    private final Gson gson = new Gson();
    private Catalog catalog;
    private AdDao dao;
    private RecommendationService recommendations;

    private DemoWallet wallet(HttpServletRequest request) {
        var session=request.getSession();
        synchronized (session) {
            if (session.getAttribute("roam.wallet") instanceof DemoWallet w) return w;
            DemoWallet w = new DemoWallet();
            session.setAttribute("roam.wallet",w);
            return w;
        }
    }

    @Override public void init() throws ServletException {
        try { catalog=new Catalog(); dao=new AdDao(); recommendations=new RecommendationService(catalog,dao); }
        catch (Exception e) { throw new ServletException("广告服务初始化失败", e); }
    }
    @Override protected void doGet(HttpServletRequest req, HttpServletResponse res) throws IOException {
        String path = req.getPathInfo() == null ? "" : req.getPathInfo();
        try {
            if (path.equals("/sites")) { json(res,200,Map.of("sites",catalog.sites())); return; }
            if (path.startsWith("/sites/")) {
                var site=catalog.site(path.substring(7));
                if (site == null) error(res,404,"站点不存在"); else json(res,200,site);
                return;
            }
            if (path.equals("/ads")) {
                List<Ad> ads = new ArrayList<>(catalog.ads());
                ads.addAll(dao.campaigns().approvedAds(false));
                json(res,200,Map.of("ads",ads)); return;
            }
            if (path.startsWith("/ads/")) {
                var ad=publicAd(path.substring(5));
                if (ad == null) error(res,404,"广告不存在"); else json(res,200,ad);
                return;
            }
            if (path.equals("/consent")) { json(res,200,Map.of("enabled",dao.enabled(visitor(req)))); return; }
            if (path.equals("/profile")) {
                json(res,200,recommendations.profile(visitor(req))); return;
            }
            if (path.equals("/demo-wallet")) {
                json(res,200,Map.of("balance",wallet(req).balance())); return;
            }
            if (path.equals("/recommend")) {
                String siteId = req.getParameter("siteId");
                var site=catalog.site(siteId);
                if (site == null && !"home".equals(siteId)) { error(res,400,"请选择有效的站点"); return; }
                var result = recommendations.recommend(visitor(req),site,req.getParameter("exclude"));
                if (result.ad() == null) {
                    var empty = new JsonObject();
                    empty.add("ad",com.google.gson.JsonNull.INSTANCE);
                    empty.addProperty("personalized",false);
                    empty.addProperty("reason",result.reason());
                    json(res,200,empty);
                } else if ("1".equals(req.getParameter("classroom")) &&
                        !result.ad().id().startsWith(Campaign.PREFIX)) {
                    DemoWallet w=wallet(req);
                    json(res,200,Map.of("ad",result.ad(),"personalized",result.personalized(),
                            "reason",result.reason(),"eventId",w.issue(siteId,result.ad().id()),
                            "balance",w.balance()));
                } else json(res,200,result);
                return;
            }
            if (path.equals("/stats")) { json(res,200,Map.of("stats",dao.stats(),"daily",dao.daily())); return; }
            if (path.startsWith("/charges/")) {
                if (ConsoleSession.GUEST.equals(ConsoleSession.role(req))) {
                    error(res,403,"请先登录工作台"); return;
                }
                json(res,200,Map.of("charges",dao.campaigns().charges(path.substring(9)))); return;
            }
            if (path.equals("/console")) {
                String role = ConsoleSession.role(req);
                json(res,200,Map.of("role",role,"demo",ConsoleSession.demo(req),
                        "readOnly",ConsoleSession.readOnly(req),"campaigns",
                        ConsoleSession.GUEST.equals(role) ? List.of() : dao.campaigns().all()));
                return;
            }
            error(res,404,"接口不存在");
        } catch (SQLException e) { fail(res,e); }
    }
    @Override protected void doPost(HttpServletRequest req, HttpServletResponse res) throws IOException {
        String path=req.getPathInfo() == null ? "" : req.getPathInfo();
        if (!sameOrigin(req)) { error(res,403,"请求来源不匹配"); return; }
        JsonObject body = parse(req,res);
        if (body == null) return;
        try {
            if (path.equals("/demo-wallet")) {
                if (!"reset".equals(field(body,"action"))) { error(res,400,"未知操作"); return; }
                var session=req.getSession();
                DemoWallet w=new DemoWallet();
                synchronized (session) { session.setAttribute("roam.wallet",w); }
                json(res,200,Map.of("balance",w.balance())); return;
            }
            if (path.equals("/session")) {
                String role = field(body,"role");
                if (ConsoleSession.readOnly(req)) { error(res,403,"当前后台为只读模式"); return; }
                if (!ConsoleSession.login(req,role,field(body,"password"))) {
                    error(res,401,"角色或口令不正确"); return;
                }
                json(res,200,Map.of("ok",true,"role",role)); return;
            }
            if (path.equals("/campaigns")) {
                if (!ConsoleSession.ADVERTISER.equals(ConsoleSession.role(req))) {
                    error(res,403,"请先以广告商身份登录"); return;
                }
                try {
                    Campaign draft = Campaign.draft(catalog,field(body,"title"),field(body,"description"),
                            field(body,"productName"),field(body,"category"),field(body,"image"),field(body,"budget"));
                    dao.campaigns().submit(draft);
                    json(res,201,Map.of("campaign",draft));
                } catch (IllegalArgumentException invalid) { error(res,400,invalid.getMessage()); }
                return;
            }
            if (path.startsWith("/campaigns/")) {
                if (!ConsoleSession.ADMIN.equals(ConsoleSession.role(req))) {
                    error(res,403,"请先以管理员身份登录"); return;
                }
                String id = path.substring("/campaigns/".length());
                var transition = Campaign.transition(field(body,"action"));
                if (transition == null) { error(res,400,"请选择有效的审核或投放操作"); return; }
                boolean changed = dao.campaigns().change(id,transition);
                Campaign campaign = dao.campaigns().find(id);
                if (campaign == null) error(res,404,"广告计划不存在");
                else if (!changed) error(res,409,"该计划当前状态不允许此操作，请刷新后重试");
                else json(res,200,Map.of("campaign",campaign));
                return;
            }
            if (path.equals("/consent")) {
                String action=field(body,"action");
                String id=visitor(req);
                if ("enable".equals(action)) {
                    if (id == null || !dao.enabled(id)) id=UUID.randomUUID().toString();
                    dao.enable(id); setCookie(req,res,id,30*24*3600); json(res,200,Map.of("enabled",true));
                } else if ("disable".equals(action)) {
                    dao.disable(id); setCookie(req,res,"",0); json(res,200,Map.of("enabled",false));
                } else error(res,400,"授权操作无效");
                return;
            }
            if (path.equals("/behavior")) {
                String site=field(body,"siteId"), articleId=field(body,"articleId");
                var article=catalog.article(site,articleId);
                if (article == null) { error(res,400,"站点或文章无效"); return; }
                if (!dao.record(visitor(req),site,articleId,article.category())) { error(res,403,"请先开启个性化推荐"); return; }
                json(res,200,Map.of("ok",true)); return;
            }
            if (path.equals("/feedback")) {
                String action=field(body,"action");
                String ad=field(body,"adId");
                if ("reset".equals(action)) ad=null;
                else if (!"hide".equals(action) || publicAd(ad) == null) { error(res,400,"请选择有效的广告与反馈操作"); return; }
                if (!dao.feedback(visitor(req),ad)) { error(res,403,"请先开启个性化推荐"); return; }
                json(res,200,Map.of("ok",true)); return;
            }
            if (path.equals("/impressions") || path.equals("/clicks")) {
                String site=field(body,"siteId"), ad=field(body,"adId");
                if ((!"home".equals(site) && catalog.site(site)==null) || publicAd(ad)==null) {
                    error(res,400,"站点或广告无效"); return;
                }
                String eventId = body.has("eventId") ? field(body,"eventId") : null;
                if (eventId != null && !eventId.matches("[a-zA-Z0-9_-]{1,128}")) { error(res,400,"展示编号格式无效"); return; }
                if (eventId == null && ad.startsWith(Campaign.PREFIX)) { error(res,400,"投放计划需要展示编号"); return; }
                if (path.equals("/clicks") && "1".equals(field(body,"classroom"))) {
                    DemoWallet w=wallet(req);
                    synchronized (w) {
                        boolean valid=w.matches(eventId,site,ad);
                        if (valid && w.balance()>0) {
                            dao.count(site,ad,true,eventId);
                            json(res,200,Map.of("charged",true,"balance",w.spend(eventId)));
                        } else {
                            json(res,200,Map.of("charged",false,"balance",w.balance()));
                        }
                    }
                    return;
                }
                if (!dao.count(site,ad,path.equals("/clicks"),eventId)) {
                    error(res,409,"该广告已停止投放"); return;
                }
                json(res,200,Map.of("ok",true)); return;
            }
            error(res,404,"接口不存在");
        } catch (SQLException e) { fail(res,e); }
    }
    @Override protected void doDelete(HttpServletRequest req, HttpServletResponse res) throws IOException {
        if (!sameOrigin(req)) { error(res,403,"请求来源不匹配"); return; }
        if (!"/session".equals(req.getPathInfo())) { error(res,404,"接口不存在"); return; }
        ConsoleSession.logout(req);
        json(res,200,Map.of("ok",true,"role",ConsoleSession.GUEST));
    }
    private Ad publicAd(String id) throws SQLException {
        return id.startsWith(Campaign.PREFIX) ? dao.campaigns().approvedAd(id) : catalog.ad(id);
    }
    private String visitor(HttpServletRequest req) {
        Cookie[] cookies=req.getCookies();
        if (cookies != null) for(Cookie c:cookies) if(COOKIE.equals(c.getName()) && c.getValue().matches("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")) return c.getValue();
        return null;
    }
    private void setCookie(HttpServletRequest req,HttpServletResponse res,String value,int maxAge) {
        Cookie cookie=new Cookie(COOKIE,value); cookie.setHttpOnly(true); cookie.setSecure(req.isSecure());
        cookie.setPath(req.getContextPath().isEmpty() ? "/" : req.getContextPath()+"/"); cookie.setMaxAge(maxAge); cookie.setAttribute("SameSite","Lax"); res.addCookie(cookie);
    }
    private boolean sameOrigin(HttpServletRequest req) {
        String origin=req.getHeader("Origin"); if (origin == null) return true;
        boolean defaultPort=("http".equals(req.getScheme()) && req.getServerPort()==80) || ("https".equals(req.getScheme()) && req.getServerPort()==443);
        String host=req.getServerName(); if(host.contains(":") && !host.startsWith("[")) host="["+host+"]";
        return origin.equals(req.getScheme()+"://"+host+(defaultPort ? "" : ":"+req.getServerPort()));
    }
    private JsonObject parse(HttpServletRequest req,HttpServletResponse res) throws IOException {
        if (req.getContentType()==null || !req.getContentType().toLowerCase(java.util.Locale.ROOT).startsWith("application/json")) { error(res,415,"请发送 JSON 数据"); return null; }
        if (req.getContentLengthLong()>8192) { error(res,413,"请求过大"); return null; }
        req.setCharacterEncoding("UTF-8"); StringBuilder body=new StringBuilder(); char[] b=new char[1024]; int n;
        while((n=req.getReader().read(b))!=-1) { body.append(b,0,n); if(body.length()>8192) { error(res,413,"请求过大"); return null; } }
        try { var data=JsonParser.parseString(body.toString()); if(data.isJsonObject()) return data.getAsJsonObject(); }
        catch (RuntimeException ignored) { }
        error(res,400,"JSON 格式无效"); return null;
    }
    private String field(JsonObject obj,String name) {
        try { return obj.has(name) && obj.get(name).isJsonPrimitive() ? obj.get(name).getAsString() : ""; }
        catch (RuntimeException ignored) { return ""; }
    }
    private void fail(HttpServletResponse res, Exception e) throws IOException { getServletContext().log("广告数据库操作失败",e); error(res,500,"服务暂时不可用"); }
    private void error(HttpServletResponse res,int code,String message) throws IOException { json(res,code,Map.of("error",message)); }
    private void json(HttpServletResponse res,int code,Object value) throws IOException {
        res.setStatus(code); res.setCharacterEncoding("UTF-8"); res.setContentType("application/json"); res.setHeader("Cache-Control","no-store");
        res.getWriter().write(value instanceof JsonObject object ? object.toString() : gson.toJson(value));
    }
}
