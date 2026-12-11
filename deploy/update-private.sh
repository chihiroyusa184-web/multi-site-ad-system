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
rollback() {
  echo '新版本启动失败，正在恢复原 WAR。' >&2
  systemctl stop cross-ad-v1.service || true
  install -o crossadv1 -g crossadv1 -m 644 "$backup" "$current"
  systemctl start cross-ad-v1.service || true
}
trap rollback ERR
systemctl stop cross-ad-v1.service
install -o crossadv1 -g crossadv1 -m 644 "$new_war" "$current"
systemctl start cross-ad-v1.service
ready=0
for i in $(seq 1 45); do
  if curl -fsS --max-time 2 http://127.0.0.1:8090/ad-v1/ >/dev/null; then ready=1; break; fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then false; fi
trap - ERR
echo "新版本已启动，原 WAR 备份于 $backup；数据库未删除。"
