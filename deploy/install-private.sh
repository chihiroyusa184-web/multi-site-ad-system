#!/usr/bin/env bash
# 首次安装到专用位置。只监听服务器回环地址，不修改 Caddy 或其他项目。
# 不要自动执行：先检查目标服务器、参数和脚本；须以 root 运行。
set -euo pipefail
if [[ ${EUID} -ne 0 || $# -ne 2 ]]; then
  echo '用法：sudo bash install-private.sh <Tomcat 11 目录> <ad-v1.war 路径>' >&2
  exit 2
fi
tomcat=$(realpath "$1")
war=$(realpath "$2")
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
test -f "$tomcat/bin/catalina.sh" && test -f "$war" || { echo 'Tomcat 或 WAR 不存在' >&2; exit 1; }
for path in /opt/cross-ad-v1 /var/lib/cross-ad-v1 /etc/cross-ad-v1 /etc/systemd/system/cross-ad-v1.service; do
  if [[ -e "$path" ]]; then echo "已存在 $path；拒绝覆盖。升级请先备份并制定单独方案。" >&2; exit 1; fi
done
if id crossadv1 >/dev/null 2>&1; then echo 'crossadv1 账号已存在，拒绝复用。' >&2; exit 1; fi
if ss -lnt | awk '{print $4}' | grep -Eq '(^|:)8090$'; then echo '8090 端口已占用，停止安装。' >&2; exit 1; fi
useradd --system --home-dir /var/lib/cross-ad-v1 --shell /usr/sbin/nologin crossadv1
install -d -m 755 /opt/cross-ad-v1 /var/lib/cross-ad-v1/tomcat /etc/cross-ad-v1
cp -a "$tomcat" /opt/cross-ad-v1/tomcat
chmod +x /opt/cross-ad-v1/tomcat/bin/*.sh
cp -a /opt/cross-ad-v1/tomcat/conf /var/lib/cross-ad-v1/tomcat/conf
install -d /var/lib/cross-ad-v1/tomcat/{logs,temp,work,webapps} /var/lib/cross-ad-v1/data
install -m 644 "$here/server-private.xml" /var/lib/cross-ad-v1/tomcat/conf/server.xml
install -m 644 "$war" /var/lib/cross-ad-v1/tomcat/webapps/ad-v1.war
install -m 600 "$here/app.env.example" /etc/cross-ad-v1/app.env
chown -R crossadv1:crossadv1 /var/lib/cross-ad-v1
install -m 644 "$here/cross-ad-v1.service" /etc/systemd/system/cross-ad-v1.service
systemctl daemon-reload
systemctl enable --now cross-ad-v1.service
echo '服务已启动：仅监听服务器本机 8090。尚未配置 Caddy、公网域名或证书。'
