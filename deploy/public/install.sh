#!/usr/bin/env bash
# 在已使用 Caddy 的 Ubuntu 上部署隔离站点。依次运行 prepare 和 publish。
set -euo pipefail
cd "$(dirname "$(realpath "$0")")"
fail(){ echo "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || fail '请用 sudo 运行。'
dest=/opt/roam-public
unit=/etc/systemd/system/roam-public.service
domain=xn--4rr70v.site
health(){
    curl -fsS --max-time 4 http://127.0.0.1:18090/ad-v1/sitemap.xml | grep '<urlset ' >/dev/null &&
    curl -fsS --max-time 4 http://127.0.0.1:18090/ad-v1/api/console | grep '"demo":false' >/dev/null
}
if [[ $# -eq 0 ]]; then fail "请指定 prepare 或 publish"; fi
if [[ $1 == prepare ]]; then
    [[ -s tomcat/webapps/ad-v1.war && -s public/time/site.json && -s public/trip/site.json ]] || fail '文件不全'
    [[ ! -e $dest && ! -L $dest && ! -e $unit && ! -L $unit ]] || fail '已安装或有同名目录，未覆盖。'
    if ss -ltnH 'sport = :18090' | grep -q .; then fail '18090 已在使用'; fi
    if [[ ! -x /usr/bin/java ]]; then
        apt-get update
        DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends openjdk-21-jre-headless
    fi
    major=$(/usr/bin/java -version 2>&1 | awk -F '"' '/version/ {print int($2);exit}')
    [[ $major -ge 17 ]] || fail '请先准备 JRE 17 或更高版本。'
    install -d -m 755 "$dest"
    cp -R tomcat public "$dest/"
    chmod -R u=rwX,go=rX "$dest"
    install -m 644 roam.service "$unit"
    install -m 644 roam.caddy "$dest/roam.caddy"
    systemctl daemon-reload
    systemctl start roam-public
    for i in {1..50}; do
        if health 2>/dev/null; then
            systemctl enable roam-public
            echo 'ROAM READY · 已在回环地址启动，请在确认 DNS 后启用 HTTPS。'
            exit 0
        fi
        sleep 1
    done
    echo '广告服务启动检查未通过。以下为本次启动的首批异常，原网关未改动。' >&2
    invocation=$(systemctl show -p InvocationID --value roam-public)
    if [[ -n $invocation ]]; then
        journalctl -u roam-public "_SYSTEMD_INVOCATION_ID=$invocation" --no-pager -o cat |
            grep -Ei 'caused by|exception|error|failed|denied|not found|严重|异常|失败' |
            sed -n '1,20p' >&2 || true
    fi
    fail '请检查广告服务日志和本机 18090 端口的 /ad-v1/api/console 与 /ad-v1/sitemap.xml。'
fi
[[ $1 == publish && $# == 6 ]] || fail '用法：install.sh prepare 或 install.sh publish Caddy程序 Caddyfile 网关服务名 本机公网IPv4 原网站主机名'
caddy=$2
main=$3
gateway=$4
expected=$5
original=$6
[[ -x $caddy && -f $main && ! -L $main && -r $dest/roam.caddy ]] || fail '网关或应用路径异常'
[[ $gateway =~ ^[a-zA-Z0-9._-]+$ && $original =~ ^[a-zA-Z0-9.-]+$ ]] || fail '参数异常'
systemctl is-active --quiet "$gateway" && health || fail '请先确认原有网关和新应用均可用'
grep -Fq "$original" "$main" || fail '指定的配置未包含原网站'
if grep -Eq 'xn--4rr70v\.site|roam-public/roam.caddy' "$main"; then fail '该域名可能已经接入，请先核对。'; fi
check_original(){ curl -fsS --resolve "$original:443:127.0.0.1" --max-time 10 "https://$original/" -o /dev/null; }
check_original || fail '原网站未通过 HTTPS 检查，未改动。'
for host in "$domain" {a,www,time,trip}."$domain"; do
    addresses=$(getent ahostsv4 "$host" | awk '{print $1}' | sort -u) || true
    [[ $addresses == "$expected" ]] || fail "$host 还没有指向 $expected，未改动网关。"
done
backup=$(mktemp -d /var/backups/roam-public.XXXXXXXX)
cp -p "$main" "$backup/Caddyfile"
next=$(mktemp "$(dirname "$main")/roam-next-XXXXXXXX")
cp -p "$main" "$next"
printf '\nimport /opt/roam-public/roam.caddy\n' >> "$next"
"$caddy" adapt --config "$next" --adapter caddyfile --validate >/dev/null
rollback(){
    cp -p "$backup/Caddyfile" "$main"
    systemctl restart "$gateway"
    echo "未通过检查，已还原网关配置，备份 $backup"
}
trap rollback ERR
mv "$next" "$main"
# 现有网关关闭了管理端口，校验后一次重启加载。原应用及其数据保持原样。
systemctl restart "$gateway"
for i in {1..18}; do
    if check_original 2>/dev/null; then break; fi
    sleep 1
done
check_original
health || { rollback; exit 1; }
trap - ERR
echo "网关已接入，原网站正常。网关备份 $backup"
for host in "$domain" {a,www,time,trip}."$domain"; do
    curl -fsS --resolve "$host:443:127.0.0.1" --max-time 6 "https://$host/" -o /dev/null -w "$host %{http_code}\n" || echo "$host 证书尚未确认，请稍后复查。"
done
