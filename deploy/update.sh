#!/usr/bin/env bash
# GitHub 有新版本就更新并重启（由 carat-update.timer 每分钟执行一次）
set -euo pipefail
APP=/opt/carat
cd "$APP"
sudo -u carat git fetch -q origin
LOCAL=$(sudo -u carat git rev-parse HEAD)
REMOTE=$(sudo -u carat git rev-parse '@{u}')
[ "$LOCAL" = "$REMOTE" ] && exit 0
OLD_LOCK=$(sudo -u carat git show HEAD:package-lock.json 2>/dev/null | sha1sum)
sudo -u carat git reset -q --hard "$REMOTE"
NEW_LOCK=$(sha1sum < package-lock.json)
[ "$OLD_LOCK" = "$NEW_LOCK" ] || sudo -u carat npm ci --omit=dev
systemctl restart carat
echo "updated $LOCAL -> $REMOTE"
