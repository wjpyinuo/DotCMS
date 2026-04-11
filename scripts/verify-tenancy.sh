#!/usr/bin/env bash
# 租户隔离验证脚本
# 检查代码中是否有残留的 findUnique 调用（应全部迁移至 findFirst）
set -euo pipefail

echo "=== DotCMS 租户隔离验证 ==="

SRC_DIR="apps/api/src"
EXIT_CODE=0

# 1. 检查 findUnique 残留（排除注释和中间件防御层）
echo ""
echo "[1/3] 检查 findUnique 残留调用..."
FINDUNIQUE_HITS=$(grep -rn "\.findUnique(" "$SRC_DIR" \
  --include="*.ts" \
  | grep -v "middleware/tenant.ts" \
  | grep -v "^\s*//" \
  | grep -v ".test." \
  || true)

if [ -n "$FINDUNIQUE_HITS" ]; then
  echo "❌ 发现 findUnique 残留调用（应迁移至 findFirst）:"
  echo "$FINDUNIQUE_HITS"
  EXIT_CODE=1
else
  echo "✅ 无 findUnique 残留"
fi

# 2. 检查 repository 中的 create/update 是否缺少 tenantId 注入
echo ""
echo "[2/3] 检查 create/update 调用是否显式传入 tenantId..."
# 查找 .create({ data: 但没有 tenantId 的模式
MISSING_TENANT=$(grep -rn "\.create({" "$SRC_DIR/repositories" \
  --include="*.ts" \
  -A 5 \
  | grep -v "tenantId" \
  | grep -v "\.test\." \
  | grep "data:" \
  || true)

if [ -n "$MISSING_TENANT" ]; then
  echo "⚠ 可能缺少 tenantId 注入（Prisma middleware 会自动补全，但建议显式传入）:"
  echo "$MISSING_TENANT" | head -10
else
  echo "✅ create 调用均有 tenantId 处理"
fi

# 3. 检查租户模型列表是否完整
echo ""
echo "[3/3] 检查 tenant middleware 中的模型列表..."
MODELS_IN_TENANT=$(grep -o "'[A-Z][a-zA-Z]*'" "$SRC_DIR/middleware/tenant.ts" | sort -u | wc -l)
MODELS_IN_SCHEMA=$(find packages/db/prisma/schema -name "*.prisma" -exec grep "^model " {} \; | awk '{print $2}' | sort -u | wc -l)
echo "  租户中间件覆盖: $MODELS_IN_TENANT 个模型"
echo "  Prisma Schema 定义: $MODELS_IN_SCHEMA 个模型"

if [ "$MODELS_IN_TENANT" -lt "$MODELS_IN_SCHEMA" ]; then
  echo "⚠ 租户中间件模型列表可能不完整，差值约 $((MODELS_IN_SCHEMA - MODELS_IN_TENANT)) 个"
  echo "  请检查 middleware/tenant.ts 中的 tenantModels 数组"
else
  echo "✅ 模型列表完整"
fi

echo ""
if [ $EXIT_CODE -eq 0 ]; then
  echo "✅ 租户隔离验证通过"
else
  echo "❌ 租户隔离验证失败，请修复上述问题"
fi

exit $EXIT_CODE
