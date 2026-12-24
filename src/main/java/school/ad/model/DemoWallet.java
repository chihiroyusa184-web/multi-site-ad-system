package school.ad.model;

import java.util.LinkedHashMap;
import java.util.UUID;

/** 课堂预算只属于当前 Session，独立于工作台中已审核的投放计划。 */
public final class DemoWallet {
    private record Offer(String site, String ad) {}
    private final LinkedHashMap<String, Offer> offers = new LinkedHashMap<>();
    private int balance = 20;

    public synchronized int balance() { return balance; }

    public synchronized String issue(String site, String ad) {
        if (offers.size() >= 32) offers.remove(offers.keySet().iterator().next());
        String id = UUID.randomUUID().toString();
        offers.put(id, new Offer(site,ad));
        return id;
    }

    public synchronized boolean matches(String id, String site, String ad) {
        return new Offer(site,ad).equals(offers.get(id));
    }

    public synchronized int spend(String id) {
        if (balance > 0 && offers.remove(id) != null) balance--;
        return balance;
    }
}
