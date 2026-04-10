#!/bin/sh
# 自动初始化 TLS 证书
# 优先使用 Let's Encrypt 证书，不存在则生成自签名证书（仅开发用）
CERT_DIR=/etc/nginx/certs
if [ ! -f "$CERT_DIR/fullchain.pem" ]; then
  echo "[TLS] 未找到证书，生成自签名证书（仅开发用）..."
  openssl req -x509 -nodes -days 365 \
    -newkey rsa:2048 \
    -keyout "$CERT_DIR/privkey.pem" \
    -out "$CERT_DIR/fullchain.pem" \
    -subj "/CN=localhost/O=DotCMS" \
    2>/dev/null
  echo "[TLS] 自签名证书已生成"
else
  echo "[TLS] 使用已有证书"
fi
