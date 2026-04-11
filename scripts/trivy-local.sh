#!/usr/bin/env bash
# trivy-local.sh — 本地 Docker 镜像安全预扫描
# 用法: ./scripts/trivy-local.sh [IMAGE_TAG]
# 依赖: trivy (brew install trivy / apt install trivy)
set -euo pipefail

TAG="${1:-latest}"
IMAGES=("dotcms-api" "dotcms-web" "dotcms-admin")

if ! command -v trivy &>/dev/null; then
  echo "❌ trivy 未安装。安装方式:"
  echo "   brew install trivy         # macOS"
  echo "   apt install trivy          # Debian/Ubuntu"
  echo "   curl -sfL https://raw.githubusercontent.com/aquasecurity/trivy/main/contrib/install.sh | sh"
  exit 1
fi

echo "=== DotCMS 本地 Trivy 扫描 ==="
echo "Tag: $TAG"
echo ""

FAIL=0
for img in "${IMAGES[@]}"; do
  full="${img}:${TAG}"
  echo "--- $full ---"
  if docker image inspect "$full" &>/dev/null; then
    trivy image --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 "$full" || FAIL=1
  else
    echo "  (镜像不存在，跳过)"
  fi
  echo ""
done

[ "$FAIL" -eq 0 ] && echo "✅ 无 CRITICAL/HIGH 漏洞" || echo "❌ 发现漏洞，详见上方输出"
exit $FAIL
