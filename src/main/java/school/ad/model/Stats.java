package school.ad.model;

/** 不含访客身份的广告展示和点击汇总。 */
public record Stats(String siteId, String adId, int impressions, int clicks) {}
