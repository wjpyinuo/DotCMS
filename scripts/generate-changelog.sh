#!/usr/bin/env bash
# 生成 CHANGELOG.md — 从 conventional commits 自动生成
#
# 用法: bash scripts/generate-changelog.sh [since_tag]
# 示例: bash scripts/generate-changelog.sh v4.0.0
#       bash scripts/generate-changelog.sh (全部历史)

set -euo pipefail

SINCE="${1:-}"
OUTPUT="CHANGELOG.md"
VERSION=$(node -p "require('./package.json').version")
DATE=$(date +%Y-%m-%d)

# 获取 commits
if [ -n "$SINCE" ]; then
  RANGE="${SINCE}..HEAD"
else
  RANGE="HEAD"
fi

# 临时文件
TMPFILE=$(mktemp)
trap 'rm -f "$TMPFILE"' EXIT

echo "# Changelog" > "$TMPFILE"
echo "" >> "$TMPFILE"
echo "All notable changes to DotCMS will be documented in this file." >> "$TMPFILE"
echo "" >> "$TMPFILE"
echo "## [${VERSION}] - ${DATE}" >> "$TMPFILE"
echo "" >> "$TMPFILE"

# 按类型分组
declare -A SECTIONS=(
  [feat]="✨ Features"
  [fix]="🐛 Bug Fixes"
  [perf]="⚡ Performance"
  [refactor]="♻️ Refactoring"
  [docs]="📝 Documentation"
  [test]="✅ Tests"
  [ci]="🔧 CI/CD"
  [chore]="🔨 Chores"
  [style]="💄 Style"
  [build]="📦 Build"
  [revert]="⏪ Reverts"
)

FIRST=true
for type in feat fix perf refactor docs test ci chore style build revert; do
  TITLE="${SECTIONS[$type]}"
  COMMITS=$(git log ${RANGE:+$RANGE} --oneline --no-merges --grep="^${type}" 2>/dev/null || true)

  if [ -n "$COMMITS" ]; then
    if [ "$FIRST" = true ]; then
      FIRST=false
    fi
    echo "### ${TITLE}" >> "$TMPFILE"
    echo "" >> "$TMPFILE"

    while IFS= read -r line; do
      # 提取 scope 和 message
      HASH=$(echo "$line" | awk '{print $1}')
      MSG=$(echo "$line" | sed "s/^[a-f0-9]* ${type}(\([^)]*\)): /(/" | sed "s/^[a-f0-9]* ${type}: //")
      SCOPE=$(echo "$line" | grep -oP "(?<=${type}\()\w+(?=\))" || true)

      if [ -n "$SCOPE" ]; then
        echo "- **${SCOPE}**: ${MSG} (\`${HASH}\`)" >> "$TMPFILE"
      else
        echo "- ${MSG} (\`${HASH}\`)" >> "$TMPFILE"
      fi
    done <<< "$COMMITS"
    echo "" >> "$TMPFILE"
  fi
done

# 如果没有找到任何 commit，写一个默认说明
if [ "$FIRST" = true ]; then
  echo "No notable changes yet." >> "$TMPFILE"
  echo "" >> "$TMPFILE"
fi

# 追加旧版本（如果现有 CHANGELOG 有内容）
if [ -f "$OUTPUT" ]; then
  # 提取旧版本内容（跳过第一个 ## 之前的内容）
  OLD_CONTENT=$(awk '/^## \[/{found=1} found{print}' "$OUTPUT" | grep -v "^## \[${VERSION}\]" || true)
  if [ -n "$OLD_CONTENT" ]; then
    echo "---" >> "$TMPFILE"
    echo "" >> "$TMPFILE"
    echo "$OLD_CONTENT" >> "$TMPFILE"
  fi
fi

mv "$TMPFILE" "$OUTPUT"
echo "✅ CHANGELOG.md 已更新 (v${VERSION}, ${DATE})"
