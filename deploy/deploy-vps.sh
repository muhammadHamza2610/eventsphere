#!/usr/bin/env bash
set -euo pipefail

# EventSphere – Automated Ubuntu VPS Deployment Script
# Usage: bash deploy/deploy-vps.sh yourdomain.com

DOMAIN="${1:-}"
APP_DIR="/var/www/eventsphere"

echo "==> Installing system dependencies..."
sudo apt-get update -y
sudo apt-get install -y nginx certbot python3-certbot-nginx mysql-server git curl

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

sudo npm install -g pm2

echo "==> Installing backend dependencies..."
cd "$APP_DIR/backend"
npm ci --omit=dev

echo "==> Building frontend production bundle..."
cd "$APP_DIR/frontend"
npm ci
npm run build

echo "==> Starting API with PM2..."
cd "$APP_DIR"
mkdir -p logs uploads/events uploads/avatars uploads/branding
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup || true

echo "==> Configuring Nginx..."
if [ -n "$DOMAIN" ]; then
  sudo sed "s/YOUR_DOMAIN/$DOMAIN/g" deploy/nginx-eventsphere.conf | sudo tee /etc/nginx/sites-available/eventsphere >/dev/null
  sudo ln -sf /etc/nginx/sites-available/eventsphere /etc/nginx/sites-enabled/eventsphere
  sudo nginx -t
  sudo systemctl reload nginx
  echo "==> Run SSL setup: sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN"
fi

echo "==> EventSphere deployment complete!"
