package school.ad.model;

import java.util.Map;
import java.util.UUID;
import school.ad.data.Catalog;

/** 课堂模拟投放。预算和消耗均为整数元，普通浏览端只拿到 asAd() 的公开字段。 */
public record Campaign(String id, String title, String description, String productName,
                       String category, String image, int budget, int spent, int impressions,
                       int clicks, String status, long createdAt) {
    public static final String PREFIX = "campaign-";
    public static final int MAX_BUDGET = 1_000_000;

    /** 状态由服务器决定，客户端只提交动作。 */
    public record Transition(String from, String to) {}
    private static final Map<String, Transition> ACTIONS = Map.of(
            "approve", new Transition("pending","active"),
            "reject", new Transition("pending","rejected"),
            "pause", new Transition("active","paused"),
            "resume", new Transition("paused","active"));

    public static Transition transition(String action) { return ACTIONS.get(action); }

    public static Campaign draft(Catalog catalog, String title, String description,
                                  String product, String category, String image, String budget) {
        String target = category.strip();
        String asset = image.strip();
        if (catalog.sites().stream().noneMatch(site -> site.category().equals(target)))
            throw new IllegalArgumentException("请从站点列表选择受众类别");
        if (asset.isBlank() || (catalog.sites().stream().noneMatch(site -> asset.equals(site.image()))
                && catalog.ads().stream().noneMatch(ad -> asset.equals(ad.image()))))
            throw new IllegalArgumentException("请选择素材库中的图片");
        if (!budget.matches("[1-9][0-9]{0,6}") || Integer.parseInt(budget) > MAX_BUDGET)
            throw new IllegalArgumentException("请填写 1 至 1000000 元之间的整数预算");
        return new Campaign(PREFIX + UUID.randomUUID(), text(title,"标题",60),
                text(description,"描述",300), text(product,"商品或服务名称",60),
                target,asset,Integer.parseInt(budget),0,0,0,"pending",System.currentTimeMillis());
    }

    private static String text(String value, String name, int max) {
        String cleaned = value.strip().replaceAll("[\\r\\n\\t]+"," ");
        if (cleaned.isBlank() || cleaned.codePointCount(0,cleaned.length()) > max)
            throw new IllegalArgumentException(name + "长度应为 1 至 " + max + " 个字符");
        if (cleaned.contains("<") || cleaned.contains(">") || cleaned.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException(name + "请使用普通文本");
        return cleaned;
    }

    public Ad asAd() {
        return new Ad(id,title,category,description,productName,image,null,null);
    }
}
