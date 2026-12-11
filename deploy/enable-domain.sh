#!/usr/bin/env bash
# Enable only this project on a.广告.site; preserve and validate the existing Caddy configuration.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run as root.' >&2; exit 1; }
base=/var/lib/cross-ad-v1/tomcat/conf/server.xml
main=/etc/caddy/Caddyfile
site=/etc/caddy/cross-ad-v1.caddy
[[ -f "$base" && -f "$main" && ! -e "$site" ]] || { echo 'Unexpected existing configuration; no change made.' >&2; exit 1; }
backup=$(mktemp -d /var/backups/cross-ad-v1-domain.XXXXXXXX)
cp -p "$main" "$backup/Caddyfile"
cp -p "$base" "$backup/server.xml"
rollback() {
  status=$?
  if (( status != 0 )); then
    cp -p "$backup/Caddyfile" "$main"
    cp -p "$backup/server.xml" "$base"
    rm -f "$site"
    systemctl restart cross-ad-v1 || true
    systemctl reload caddy || true
    echo 'Configuration failed; previous configuration restored.' >&2
  fi
}
trap rollback EXIT
cat > "$site" <<'EOF'
a.xn--4rr70v.site {
    encode zstd gzip
    redir / /ad-v1/ 302
    rewrite /robots.txt /ad-v1/robots.txt
    rewrite /sitemap.xml /ad-v1/sitemap.xml
    reverse_proxy 127.0.0.1:8090
}
EOF
printf '\nimport /etc/caddy/cross-ad-v1.caddy\n' >> "$main"
caddy validate --config "$main" --adapter caddyfile >/dev/null
install -m 644 /tmp/cross-ad-v1-server-public.xml "$base"
systemctl restart cross-ad-v1
for i in $(seq 1 45); do
  if curl -fsS -o /dev/null http://127.0.0.1:8090/ad-v1/api/sites; then break; fi
  if [[ $i -eq 45 ]]; then echo 'Application did not start.' >&2; exit 1; fi
  sleep 1
done
systemctl reload caddy
systemctl is-active --quiet caddy
systemctl is-active --quiet cross-ad-v1
curl -fsS -o /dev/null http://127.0.0.1:8765/
trap - EXIT
echo "DOMAIN_CONFIGURED backup=$backup"
