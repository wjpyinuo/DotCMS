#!/usr/bin/env bash
# staging-verify.sh — Staging 环境部署后验证脚本
# 用法: ./scripts/staging-verify.sh [NAMESPACE]
set -euo pipefail

NAMESPACE="${1:-dotcms-staging}"
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

pass=0; fail=0; warn=0

ok()   { echo -e "  ${GREEN}✓${NC} $1"; ((pass++)); }
bad()  { echo -e "  ${RED}✗${NC} $1"; ((fail++)); }
skip() { echo -e "  ${YELLOW}○${NC} $1 (skip)"; ((warn++)); }

echo "=== DotCMS Staging 验证 ==="
echo "Namespace: $NAMESPACE"
echo ""

# 1. Namespace exists
echo "[Namespace]"
kubectl get namespace "$NAMESPACE" &>/dev/null && ok "$NAMESPACE 存在" || bad "$NAMESPACE 不存在"

# 2. Pods running
echo "[Pods]"
pods=$(kubectl get pods -n "$NAMESPACE" --no-headers 2>/dev/null)
if [ -z "$pods" ]; then
  bad "无 Pod"
else
  total=$(echo "$pods" | wc -l)
  running=$(echo "$pods" | awk '$3=="Running"' | wc -l)
  [ "$running" -eq "$total" ] && ok "$running/$total Pods Running" || bad "$running/$total Pods Running (期望 $total)"
fi

# 3. Services
echo "[Services]"
for svc in api web admin db redis meilisearch; do
  kubectl get svc "$svc" -n "$NAMESPACE" &>/dev/null && ok "Service $svc 存在" || bad "Service $svc 缺失"
done

# 4. Health checks
echo "[Health]"
api_pod=$(kubectl get pods -n "$NAMESPACE" -l app=api -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
if [ -n "$api_pod" ]; then
  kubectl exec -n "$NAMESPACE" "$api_pod" -- wget -qO- http://localhost:3000/health &>/dev/null \
    && ok "API /health 200" || bad "API /health 不可达"
else
  skip "API Pod 不存在"
fi

web_pod=$(kubectl get pods -n "$NAMESPACE" -l app=web -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
if [ -n "$web_pod" ]; then
  kubectl exec -n "$NAMESPACE" "$web_pod" -- wget -qO- http://localhost:3001/ &>/dev/null \
    && ok "Web 200" || bad "Web 不可达"
else
  skip "Web Pod 不存在"
fi

# 5. Secrets
echo "[Secrets]"
secrets=$(kubectl get secrets -n "$NAMESPACE" dotcms-secrets --no-headers 2>/dev/null)
[ -n "$secrets" ] && ok "dotcms-secrets 存在" || bad "dotcms-secrets 缺失"

# 6. HPA
echo "[HPA]"
hpa=$(kubectl get hpa -n "$NAMESPACE" --no-headers 2>/dev/null)
[ -n "$hpa" ] && ok "HPA 已配置" || skip "HPA 未配置 (staging 可选)"

# 7. Ingress
echo "[Ingress]"
ing=$(kubectl get ingress -n "$NAMESPACE" --no-headers 2>/dev/null)
[ -n "$ing" ] && ok "Ingress 已配置" || skip "Ingress 未配置"

echo ""
echo "=== 结果: ${GREEN}${pass} 通过${NC} / ${RED}${fail} 失败${NC} / ${YELLOW}${warn} 跳过${NC} ==="
[ "$fail" -eq 0 ] && exit 0 || exit 1
