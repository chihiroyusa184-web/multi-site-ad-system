import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.concurrent.CompletableFuture;
import org.apache.catalina.startup.Tomcat;

/** 启动临时 Tomcat，模拟两位后台用户和一位读者，运行结束后退出。 */
public final class ConsoleCheck {
    private static String base;
    private static int checks;
    private static final HttpClient advertiser = client();
    private static final HttpClient admin = client();
    private static final HttpClient reader = client();
    private static final String DRAFT = """
            {"title":"春季腕表","description":"新款腕表演示。","productName":"春季腕表",
             "category":"手表","image":"watch.jpg","budget":2}
            """;

    private static HttpClient client() {
        return HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
    }
    private static void check(boolean pass, String name) {
        if (!pass) throw new AssertionError(name);
        checks++;
    }
    private static HttpRequest request(String path, String body) {
        var r = HttpRequest.newBuilder(URI.create(base+path)).header("Content-Type","application/json");
        if (body == null) return r.GET().build();
        if ("DELETE".equals(body)) return r.DELETE().build();
        return r.POST(HttpRequest.BodyPublishers.ofString(body)).build();
    }
    private static JsonObject call(HttpClient user, String path, String body, int status) throws Exception {
        var response = user.send(request(path,body),HttpResponse.BodyHandlers.ofString());
        check(response.statusCode()==status, path+" "+response.statusCode()+" "+response.body());
        return JsonParser.parseString(response.body()).getAsJsonObject();
    }
    private static String adId(String site) throws Exception {
        return call(reader,"recommend?siteId="+site,null,200).getAsJsonObject("ad").get("id").getAsString();
    }
    private static void workflow() throws Exception {
        var initial = call(reader,"console",null,200);
        check(initial.get("readOnly").getAsBoolean() && !initial.get("demo").getAsBoolean(),"只读模式");
        System.setProperty("adv1.localDemo","true");
        check(call(reader,"console",null,200).get("demo").getAsBoolean(),"课堂模式");
        check(adId("home").equals("ad-watch"),"首页专题");
        call(advertiser,"session","{\"role\":\"advertiser\"}",200);
        call(admin,"session","{\"role\":\"admin\"}",200);
        call(advertiser,"campaigns",DRAFT.replace("\"budget\":2","\"budget\":0"),400);
        String id = call(advertiser,"campaigns",DRAFT,201).getAsJsonObject("campaign").get("id").getAsString();
        String path = "campaigns/"+id;
        check(call(reader,"console",null,200).getAsJsonArray("campaigns").isEmpty(),"匿名读者无管理数据");
        check(!call(reader,"ads",null,200).toString().contains(id),"待审广告未投放");
        check(!adId("watch-1").equals(id),"待审广告不进入推荐");
        call(admin,path,"{\"action\":\"approve\"}",200);
        check(call(reader,"ads",null,200).toString().contains(id),"已审批广告可访问");
        check(adId("home").equals(id) && adId("watch-1").equals(id),"上线同类优先");
        String event = "{\"siteId\":\"home\",\"adId\":\""+id+"\",\"eventId\":\"view-1\"}";
        call(reader,"impressions",event,200);
        call(reader,"impressions",event,200);
        call(reader,"clicks",event,200);
        call(reader,"clicks",event,200);
        var active = call(advertiser,"console",null,200).getAsJsonArray("campaigns").get(0).getAsJsonObject();
        check(active.get("impressions").getAsInt()==1 && active.get("clicks").getAsInt()==1
                && active.get("spent").getAsInt()==1,"重复上报只扣一次");
        call(admin,path,"{\"action\":\"pause\"}",200);
        check(!adId("watch-1").equals(id),"暂停后没有新推荐");
        call(admin,path,"{\"action\":\"resume\"}",200);
        check(adId("watch-1").equals(id),"恢复后重新推荐");
        var requests = new ArrayList<CompletableFuture<HttpResponse<String>>>();
        for (int i=2;i<=5;i++) {
            String body = event.replace("view-1","view-"+i);
            requests.add(reader.sendAsync(request("clicks",body),HttpResponse.BodyHandlers.ofString()));
        }
        int accepted=0;
        for (var result:requests) {
            int status = result.join().statusCode();
            check(status==200 || status==409,"并发点击应成功或返回预算用尽");
            if(status==200) accepted++;
        }
        check(accepted==1,"仅剩一元时只能成功一次");
        var finalState = call(admin,"console",null,200).getAsJsonArray("campaigns").get(0).getAsJsonObject();
        check(finalState.get("spent").getAsInt()==2 && finalState.get("clicks").getAsInt()==2
                && finalState.get("status").getAsString().equals("exhausted"),"预算用完自动下线");
        check(adId("home").equals("ad-watch"),"首页恢复默认");
        call(reader,"charges/"+id,null,403);
        var entries=call(advertiser,"charges/"+id,null,200).getAsJsonArray("charges");
        check(entries.size()==2,"两次有效点击只有两笔账");
        check(entries.get(0).getAsJsonObject().get("balance").getAsInt()==0 &&
              entries.get(1).getAsJsonObject().get("balance").getAsInt()==1,"扣费记录能核对余额");
        call(reader,"ads/"+id,null,200);
        String second = call(advertiser,"campaigns",DRAFT,201).getAsJsonObject("campaign").get("id").getAsString();
        call(admin,"campaigns/"+second,"{\"action\":\"reject\"}",200);
        check(!call(reader,"ads",null,200).toString().contains(second),"驳回后不公开");
        call(admin,"session","DELETE",200);
        check(call(admin,"console",null,200).get("role").getAsString().equals("guest"),"正常退出");
        call(advertiser,"session","DELETE",200);
    }
    public static void main(String[] args) throws Exception {
        Path temp = Path.of(args[0]);
        System.setProperty("catalina.home",args[1]);
        System.setProperty("adv1.data",temp.resolve("test-data").toString());
        System.clearProperty("adv1.localDemo");
        Tomcat server = new Tomcat();
        server.setBaseDir(temp.resolve("base").toString());
        server.setPort(0);
        server.getConnector().setProperty("address","127.0.0.1");
        server.addWebapp("/ad-v1",temp.resolve("app").toString());
        try {
            server.start();
            base="http://127.0.0.1:"+server.getConnector().getLocalPort()+"/ad-v1/api/";
            workflow();
            System.out.println("PASS "+checks+" console and budget checks");
        } finally {
            server.stop();
            server.destroy();
        }
    }
}
