package school.ad.model;

import java.net.URI;

/** 一条广告；商家明确授权的推广地址为可选项。 */
public record Ad(String id, String title, String category, String description,
                 String productName, String image, String provider, String landingUrl) {
    public Ad {
        // 非法地址不参与展示；浏览器亦会再次检查。不能把任意输入当作跳转地址。
        landingUrl = safeHttpsUrl(landingUrl);
        provider = provider == null || provider.isBlank() || provider.length() > 50
                ? null : provider.strip();
    }

    private static String safeHttpsUrl(String raw) {
        if (raw == null || raw.isBlank() || raw.length() > 2048 || !raw.equals(raw.strip())) return null;
        try {
            URI uri = URI.create(raw);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isBlank()
                    || uri.getRawUserInfo() != null || uri.getPort() == 0 || uri.getPort() > 65535) return null;
            return uri.toASCIIString();
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }
}
