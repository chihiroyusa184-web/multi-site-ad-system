package school.ad.controller;

import jakarta.servlet.*;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import school.ad.data.Catalog;

/** 让每个主题和示例广告拥有独立的标题与摘要，未运行脚本也能读到正文。 */
@WebFilter({"/index.html", "/ads.html", "/partners.html", "/site.html", "/ad.html", "/sitemap.xml"})
public final class PageMetadataFilter extends HttpFilter {
    private final Map<String,String> pages = new LinkedHashMap<>();
    private static final String BASE = "https://xn--4rr70v.site/ad-v1/";
    private String sitemap;

    @Override public void init() throws ServletException {
        Catalog catalog = new Catalog();
        String siteTemplate = read("/site.html"), adTemplate = read("/ad.html");
        StringBuilder siteLinks=new StringBuilder(), adLinks=new StringBuilder();
        for (var item : catalog.sites()) {
            siteLinks.append(link("site.html?id="+item.id(),item.name()));
            String stories = item.articles().stream().map(a ->
                    "<h2>"+escape(a.title())+"</h2><p>"+escape(a.summary())+"</p>").collect(Collectors.joining());
            add(siteTemplate,"site.html?id="+item.id(),item.name(),item.description(),"assets/"+item.image(),stories);
        }
        for (var item : catalog.ads()) {
            adLinks.append(link("ad.html?id="+item.id(),item.productName()));
            String image = item.id().equals("ad-watch") ? "studio/watch-cover.webp" : "assets/"+item.image();
            add(adTemplate,"ad.html?id="+item.id(),item.productName(),item.description(),image,"");
        }
        directory("index.html","漫游 ROAM · 探索生活服务与主题站",siteLinks.toString());
        directory("ads.html","广告图鉴",adLinks.toString());
        directory("partners.html","漫游合作站",link("https://time.xn--4rr70v.site/","时计研究所")
                +link("https://trip.xn--4rr70v.site/","山野周刊"));
        // 站点地图只取审核过的公开目录，不包含访客数据、工作台或临时投放。
        sitemap = pages.keySet().stream()
                .map(key -> key.equals("/index.html") ? "" : key.substring(1))
                .map(key -> "<url><loc>"+escape(BASE+key)+"</loc></url>")
                .collect(Collectors.joining("\n","<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
                        +"<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n","\n</urlset>\n"));
    }
    private static String link(String href,String label) {
        return "<li><a href=\""+escape(href)+"\">"+escape(label)+"</a></li>";
    }
    private void directory(String key,String title,String links) throws ServletException {
        String body="<main id=\"main\"><section class=\"directory\"><h1>"+escape(title)+"</h1>"
                +"<p><a href=\"./\">发现</a>　<a href=\"ads.html\">广告图鉴</a>　"
                +"<a href=\"partners.html\">合作站</a></p><ul>"+links+"</ul></section></main>";
        pages.put("/"+key,read("/"+key).replace("<main id=\"main\"></main>",body));
    }
    private String read(String file) throws ServletException {
        try (var input = getServletContext().getResourceAsStream(file)) {
            if (input == null) throw new ServletException("缺少页面 "+file);
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) { throw new ServletException(e); }
    }
    private static String escape(String s) {
        return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;");
    }
    private void add(String template,String key,String name,String description,String image,String body) {
        String title=escape(name),intro=escape(description);
        String metadata="<title>"+title+" · 漫游 ROAM</title>\n"
                +"<meta name=\"description\" content=\""+intro+"\">\n"
                +"<link rel=\"canonical\" href=\""+escape(BASE+key)+"\">\n"
                +"<meta property=\"og:title\" content=\""+title+"\">\n"
                +"<meta property=\"og:description\" content=\""+intro+"\">\n"
                +"<meta property=\"og:image\" content=\""+escape(BASE+image)+"\">";
        int start=template.indexOf("<title>"), end=template.indexOf('>',template.indexOf("<meta name=\"description\""));
        String page=template.substring(0,start)+metadata+template.substring(end+1);
        pages.put("/"+key,page.replace("<main id=\"main\"></main>",
                "<main id=\"main\"><section class=\"directory\"><h1>"+title+"</h1><p>"+intro+"</p>"+body+"<a href=\"./\">回到漫游首页</a></section></main>"));
    }
    @Override protected void doFilter(HttpServletRequest request,HttpServletResponse response,FilterChain chain)
            throws ServletException,IOException {
        boolean head="HEAD".equals(request.getMethod());
        String path=request.getServletPath();
        boolean detail=path.equals("/site.html")||path.equals("/ad.html");
        boolean xml=path.equals("/sitemap.xml");
        String page=xml?sitemap:pages.get(detail?path+"?id="+request.getParameter("id"):path);
        if (page==null || !(head||"GET".equals(request.getMethod()))) {
            if (page==null && detail) response.setHeader("X-Robots-Tag","noindex");
            chain.doFilter(request,response); return;
        }
        response.setContentType((xml?"application/xml":"text/html")+";charset=UTF-8");
        if (!head) response.getWriter().write(page);
    }
}
