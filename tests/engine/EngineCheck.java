package school.ad.model;

import java.nio.file.Files;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import school.ad.data.AdDao;
import school.ad.data.Catalog;

/** 独立运行，数据库放在系统临时目录，完全不触碰真实演示数据。 */
public final class EngineCheck {
    private static int checks;
    private static void check(boolean pass, String name) {
        if (!pass) throw new AssertionError(name);
        checks++;
    }

    public static void main(String[] args) throws Exception {
        var testDir = Files.createTempDirectory("roam-engine-db");
        System.setProperty("adv1.data",testDir.toString());
        AdDao db = new AdDao();
        Catalog catalog = new Catalog();
        var engine = new RecommendationService(catalog,db);
        var watch = catalog.site("watch-1");
        var coffee = catalog.site("coffee-1");
        String user = "test";
        String article = watch.articles().get(0).id();
        check(!db.record(user,watch.id(),article,watch.category()),"未授权不能写入");
        check(!db.feedback(user,"ad-watch"),"未授权不能屏蔽");
        var initial = engine.recommend(user,coffee);
        check(!initial.personalized() && initial.ad().category().equals(coffee.category()),"上下文推荐");
        db.enable(user);
        db.record(user,watch.id(),article,watch.category());
        db.record(user,watch.id(),article,watch.category());
        var profile = engine.profile(user);
        check(profile.history().size() == 1 && profile.interests().get(0).count() == 1,"重复文章去重");
        var personalized = engine.recommend(user,coffee);
        check(personalized.personalized() && personalized.ad().category().equals(watch.category()),"跨站推荐");
        var first = personalized.ad().id();
        check(!engine.recommend(user,coffee,first).ad().id().equals(first),"切换广告");
        db.feedback(user,first);
        check(!engine.recommend(user,coffee).ad().id().equals(first),"屏蔽生效");
        check(new AdDao().hidden(user).equals(List.of(first)),"屏蔽持久化");
        db.feedback(user,null);
        check(db.hidden(user).isEmpty() && db.recent(user).size() == 1,"恢复屏蔽保留历史");
        for (var ad : catalog.ads()) db.feedback(user,ad.id());
        check(engine.recommend(user,coffee).ad() == null,"全部隐藏时不强行展示");
        db.disable(user);
        check(!db.enabled(user) && db.hidden(user).isEmpty() && db.recent(user).isEmpty(),"撤销授权级联清除");

        long week = 7L*24*3600*1000;
        var ranking = RecommendationService.rank(List.of(
                new AdDao.Event("a","1","咖啡",week),
                new AdDao.Event("b","2","手表",week),
                new AdDao.Event("c","3","手表",0)),week);
        check(ranking.get(0).category().equals("手表") && ranking.get(0).score() == 121,"顺序权重和半衰期");

        for (int i=0; i<3; i++) {
            db.count(watch.id(),first,false,"id1");
            db.count(watch.id(),first,true,"id1");
            db.count(watch.id(),first,true,"id2");
            db.count(watch.id(),first,false,"id2");
        }
        var totals = db.stats().get(0);
        check(totals.impressions() == 2 && totals.clicks() == 2,"去重与乱序");
        db.count(watch.id(),first,false);
        db.count(watch.id(),first,true);
        var daily = db.daily();
        String today = LocalDate.now(ZoneId.of("Asia/Shanghai")).toString();
        check(daily.size() == 7 && daily.get(6).date().equals(today),"北京时间最近七日");
        check(daily.get(6).impressions() == 3 && daily.get(6).clicks() == 3,"兼容无事件号旧版");
        check(daily.get(5).impressions() == 0 && daily.get(5).clicks() == 0,"空白日补零");
        Files.deleteIfExists(testDir.resolve("adv1.sqlite"));
        Files.delete(testDir);
        System.out.println("PASS " + checks + " recommendation and analytics checks");
    }
}
