package school.ad.model;

/** 一条演示广告及其独立详情页数据。 */
public record Ad(String id, String title, String category, String description,
                 String productName, String image) {}
