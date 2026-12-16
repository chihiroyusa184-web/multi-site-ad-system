import java.nio.file.Files;
import java.nio.file.Path;
import org.apache.catalina.startup.Tomcat;

/** 在本机回环地址启动专用 Tomcat。 */
public class LocalTomcat {
    public static void main(String[] args) throws Exception {
        Path base = Path.of(args[0]).toAbsolutePath();
        System.setProperty("adv1.localDemo", "true");
        Files.createDirectories(base.resolve("webapps"));
        System.setProperty("catalina.home", args[2]);
        Tomcat tomcat = new Tomcat();
        tomcat.setBaseDir(base.toString());
        tomcat.setPort(8190);
        // 直接读取本次 WAR，避免旧的解压目录遮住新版 HTML 和 Servlet。
        ((org.apache.catalina.core.StandardHost)tomcat.getHost()).setUnpackWARs(false);
        tomcat.getConnector().setProperty("address", "127.0.0.1");
        tomcat.addWebapp("/ad-v1", Path.of(args[1]).toAbsolutePath().toString());
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try { tomcat.stop(); tomcat.destroy(); } catch (Exception ignored) { }
        }));
        tomcat.start();
        if (tomcat.getConnector().getLocalPort() != 8190) throw new IllegalStateException("Port unavailable");
        System.out.println("READY http://127.0.0.1:8190/ad-v1/");
        tomcat.getServer().await();
    }
}
