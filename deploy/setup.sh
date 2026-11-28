#!/usr/bin/env bash
# Carat 克拉岛 —— 新服务器一键安装（Ubuntu 22.04 / 24.04，用 root 执行）
#   用法：bash setup.sh            （没有网址：自动用 <IP>.sslip.io 免费网址 + HTTPS）
#         bash setup.sh 你的网址.com  （有自己的网址：先把网址的 A 记录指到这台服务器的 IP）
# 资料库密码只在这台服务器上输入，存到 /etc/carat.env（只有 root 能看）
set -euo pipefail
DOMAIN="${1:-}"
APP=/opt/carat
REPO=git@github.com:koryiling/Carat.git
BRANCH=carat-v1

echo "== 1/7 系统更新、安装工具 =="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https ufw

echo "== 2/7 安装 Node.js 22 =="
if ! command -v node >/dev/null || ! node -v | grep -q '^v2[2-9]'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "== 3/7 安装 Caddy（自动 HTTPS）=="
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "== 4/7 GitHub 部署钥匙（只能读取这个仓库）=="
id carat >/dev/null 2>&1 || useradd -r -m -d /home/carat -s /bin/bash carat
sudo -u carat mkdir -p /home/carat/.ssh
if [ ! -f /home/carat/.ssh/id_ed25519 ]; then
  sudo -u carat ssh-keygen -t ed25519 -N '' -C carat-server -f /home/carat/.ssh/id_ed25519 >/dev/null
fi
sudo -u carat bash -c 'ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts 2>/dev/null; sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts'
until sudo -u carat git ls-remote "$REPO" >/dev/null 2>&1; do
  echo
  echo "请把下面这一行加到 GitHub：仓库 Carat → Settings → Deploy keys → Add deploy key（不要勾 Allow write access）"
  echo "--------------------------------------------------------------------------------"
  cat /home/carat/.ssh/id_ed25519.pub
  echo "--------------------------------------------------------------------------------"
  if [ ! -t 0 ]; then echo "（没有终端可以等待：加好钥匙后再执行一次 setup.sh）"; exit 2; fi
  read -r -p "加好了按 Enter 继续……" _
done

echo "== 5/7 下载程序 =="
if [ ! -d "$APP/.git" ]; then
  mkdir -p "$APP" && chown carat:carat "$APP"
  sudo -u carat git clone -b "$BRANCH" "$REPO" "$APP"
fi
cd "$APP" && sudo -u carat git pull --ff-only && sudo -u carat npm ci --omit=dev

echo "== 6/7 资料库连接（只存在这台服务器）=="
if [ ! -s /etc/carat.env ] || ! grep -q '^DATABASE_URL=.' /etc/carat.env; then
  if [ ! -t 0 ]; then echo "缺少 /etc/carat.env 的 DATABASE_URL：请在服务器终端执行  bash /opt/carat/deploy/setup.sh  自己输入（跟 Vercel 环境变量里的 DATABASE_URL 一样）"; exit 3; fi
  echo "请贴上 Supabase 的连接字串（Supabase → Project Settings → Database → Connection string → URI，"
  echo "跟 Vercel → Settings → Environment Variables 里的 DATABASE_URL 一样）。输入时不会显示："
  read -r -s DBURL; echo
  umask 077; printf 'DATABASE_URL=%s\nPORT=3000\nNODE_ENV=production\n' "$DBURL" > /etc/carat.env
  chmod 600 /etc/carat.env
fi

echo "== 7/7 服务、自动更新、HTTPS、防火墙 =="
cp "$APP/deploy/carat.service" /etc/systemd/system/carat.service
cp "$APP/deploy/carat-update.service" /etc/systemd/system/carat-update.service
cp "$APP/deploy/carat-update.timer" /etc/systemd/system/carat-update.timer
install -m 755 "$APP/deploy/update.sh" /usr/local/bin/carat-update
systemctl daemon-reload
systemctl enable --now carat.service carat-update.timer

if [ -z "$DOMAIN" ]; then
  IP=$(curl -4 -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
  DOMAIN="$(echo "$IP" | tr . -).sslip.io"
fi
sed "s/__DOMAIN__/$DOMAIN/" "$APP/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl reload caddy || systemctl restart caddy

ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; yes | ufw enable >/dev/null || true

sleep 3
echo
echo "完成！网站：https://$DOMAIN"
echo "管理后台：https://$DOMAIN/admin.html"
echo "以后 GitHub 有新版本，服务器 1 分钟内会自己更新。"
echo "查看状态：systemctl status carat   查看日志：journalctl -u carat -n 100"
curl -fsS "http://127.0.0.1:3000/api/index?op=ping" && echo " ← 服务器正常" || echo "（服务器还在启动，稍后再看日志）"
