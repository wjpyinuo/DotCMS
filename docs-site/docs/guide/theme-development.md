# DotCMS 主题开发指南

## 概述

DotCMS 使用 **Nuxt Layers** 实现主题系统。每个主题是一个独立的 Layer 目录，可以覆盖布局、组件和样式。

## 目录结构

```
apps/web/themes/
└── my-theme/
    ├── nuxt.config.ts       # 主题专属配置（可选）
    ├── layouts/
    │   └── default.vue      # 默认布局
    ├── components/
    │   └── ...              # 组件覆盖（可选）
    ├── assets/
    │   └── css/
    │       └── theme.css    # 主题样式
    └── app/
        └── pages/           # 页面覆盖（可选）
```

## 快速开始

### 1. 创建主题目录

```bash
mkdir -p apps/web/themes/my-theme/{layouts,assets/css}
```

### 2. 编写 nuxt.config.ts

```typescript
export default defineNuxtConfig({
  app: {
    head: {
      link: [
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Your+Font&display=swap' },
      ],
    },
  },
  css: ['~/assets/css/theme.css'],
})
```

### 3. 编写主题样式 (theme.css)

使用 CSS 变量定义主题：

```css
:root {
  --theme-primary: #3b82f6;
  --theme-primary-hover: #2563eb;
  --theme-bg: #ffffff;
  --theme-bg-alt: #f9fafb;
  --theme-text: #111827;
  --theme-text-muted: #6b7280;
  --theme-border: #e5e7eb;
  --theme-radius: 0.75rem;
  --theme-shadow: 0 1px 3px rgba(0,0,0,0.1);
  --theme-font: 'Your Font', sans-serif;
}

body {
  font-family: var(--theme-font);
  color: var(--theme-text);
  background: var(--theme-bg);
}
```

### 4. 编写布局 (layouts/default.vue)

布局必须包含 `<slot />`：

```vue
<template>
  <div>
    <header>...</header>
    <main><slot /></main>
    <footer>...</footer>
  </div>
</template>
```

## CSS 变量规范

| 变量 | 用途 |
|------|------|
| `--theme-primary` | 主色调 |
| `--theme-primary-hover` | 主色调悬停 |
| `--theme-bg` | 背景色 |
| `--theme-bg-alt` | 次要背景色 |
| `--theme-text` | 文字色 |
| `--theme-text-muted` | 弱化文字色 |
| `--theme-border` | 边框色 |
| `--theme-radius` | 圆角 |
| `--theme-shadow` | 阴影 |
| `--theme-font` | 正文字体 |

## 通用组件类

主题应提供以下 CSS 类（前台页面依赖）：

| 类名 | 用途 |
|------|------|
| `.theme-card` | 卡片样式 |
| `.theme-btn` | 主按钮 |
| `.theme-btn-outline` | 描边按钮 |
| `.theme-hero` | 主视觉区域 |
| `.theme-badge` | 标签/徽章 |
| `.theme-divider` | 分隔线 |

## 切换主题

编辑 `apps/web/theme.config.ts`：

```typescript
export default {
  active: 'my-theme', // 主题目录名
}
```

或设置环境变量：

```bash
NUXT_THEME=my-theme pnpm dev
```

## 内置主题

| 主题名 | 风格 | 字体 |
|--------|------|------|
| `default` | 现代商务，蓝调 | Inter |
| `minimal` | 极简黑白，无圆角 | Noto Serif |
| `blog` | 写作风格，窄栏高行距 | Merriweather |
| `corporate` | 企业官网，青绿调 | Noto Sans |

## 注意事项

- 布局中可使用 `$t()` 做 i18n
- 主题不包含页面逻辑，页面在 `app/pages/` 中
- 可通过 `app/pages/` 覆盖默认页面
- 主题 CSS 通过 Tailwind CSS 类 + CSS 变量配合
