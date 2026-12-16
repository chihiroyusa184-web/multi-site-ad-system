package school.ad.controller;

import jakarta.servlet.*;
import jakarta.servlet.annotation.WebFilter;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;
import school.ad.data.Catalog;

/** 让每个主题和示例广告拥有独立的标题与摘要，未运行脚本也能读到正文。 */
@WebFilter({"/site.html", "/ad.html"})
public final class PageMetadataFilter extends HttpFilter {
    private final Map<String,String> pages = new HashMap<>();
    private static final String BASE = "https://a.xn--4rr70v.site/ad-v1/";

    @Override public void init() throws ServletException {
        Catalog catalog = new Catalog();
        String siteTemplate = read("/site.html"), adTemplate = read("/ad.html");
        for (var item : catalog.sites()) {
            String stories = item.articles().stream().map(a ->
                    "<h2>"+escape(a.title())+"</h2><p>"+escape(a.summary())+"</p>").collect(Collectors.joining());
            add(siteTemplate,"site.html?id="+item.id(),item.name(),item.description(),"assets/"+item.image(),stories);
        }
        for (var item : catalog.ads()) {
            String image = item.id().equals("ad-watch") ? "studio/watch-cover.webp" : "assets/"+item.image();
            add(adTemplate,"ad.html?id="+item.id(),item.productName(),item.description(),image,"");
        }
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
                "<main id=\"main\"><noscript><h1>"+title+"</h1><p>"+intro+"</p>"+body+"</noscript></main>"));
    }
    @Override protected void doFilter(HttpServletRequest request,HttpServletResponse response,FilterChain chain)
            throws ServletException,IOException {
        String page=pages.get(request.getServletPath()+"?id="+request.getParameter("id"));
        if (page==null || !request.getMethod().equals("GET")) {
            chain.doFilter(request,response); return;
        }
        response.setContentType("text/html;charset=UTF-8");
        response.getWriter().write(page);
    }
}
