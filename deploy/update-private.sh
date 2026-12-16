#!/usr/bin/env bash
# 仅更新已安装的专用服务，保留数据库；失败时恢复先前 WAR。
set -euo pipefail
if [[ ${EUID} -ne 0 || $# -ne 1 || ! -f "$1" ]]; then
  echo '用法：sudo bash update-private.sh <经过校验的新 ad-v1.war>' >&2; exit 2
fi
new_war=$(realpath "$1")
current=/var/lib/cross-ad-v1/tomcat/webapps/ad-v1.war
unit=/etc/systemd/system/cross-ad-v1.service
test -f "$current" && test -f "$unit" && id crossadv1 >/dev/null || { echo '专用服务不存在，未修改。' >&2; exit 1; }
backup_dir=/var/lib/cross-ad-v1/war-backups
install -d -m 700 "$backup_dir"
backup=$(mktemp "$backup_dir/ad-v1.XXXXXXXX.war")
cp -p "$current" "$backup"
expanded=/var/lib/cross-ad-v1/tomcat/webapps/ad-v1
db=/var/lib/cross-ad-v1/data/adv1.sqlite
if [[ -L "$expanded" || -L "$db" ]]; then echo '发现非预期链接，停止更新。' >&2; exit 1; fi
rollback() {
  echo '新版本启动失败，正在恢复原 WAR。' >&2
  systemctl stop cross-ad-v1.service || true
  if [[ -d "$expanded" ]]; then mv "$expanded" "$backup.failed"; fi
  if [[ -d "$backup.expanded" ]]; then mv "$backup.expanded" "$expanded"; fi
  install -o crossadv1 -g crossadv1 -m 644 "$backup" "$current"
  systemctl start cross-ad-v1.service || true
}
trap rollback ERR
systemctl stop cross-ad-v1.service
if [[ -f "$db" ]]; then
  python3 - "$db" "$backup.sqlite" <<'PY'
import sqlite3, sys
with sqlite3.connect("file:"+sys.argv[1]+"?mode=ro", uri=True) as source, sqlite3.connect(sys.argv[2]) as dest:
    source.backup(dest)
    if dest.execute("pragma quick_check").fetchone()[0] != "ok":
        raise RuntimeError("SQLite backup failed")
PY
  chmod 600 "$backup.sqlite"
fi
if [[ -d "$expanded" ]]; then mv "$expanded" "$backup.expanded"; fi
install -o crossadv1 -g crossadv1 -m 644 "$new_war" "$current"
systemctl start cross-ad-v1.service
ready=0
for i in $(seq 1 45); do
  if curl -fs --max-time 3 http://127.0.0.1:8090/ad-v1/api/console | grep -q '"demo":false' &&
     curl -fs --max-time 3 http://127.0.0.1:8090/ad-v1/api/ads | grep 'ad-watch-2' >/dev/null &&
     curl -fs --max-time 3 http://127.0.0.1:8090/ad-v1/ | grep -q 'app.js?v=2'; then
    ready=1; break
  fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then false; fi
trap - ERR
echo "新版本已启动，原 WAR 备份于 $backup；数据库未删除。"
