# 模板开发指南

Qidot 使用 **Nunjucks** 作为模板引擎，语法类似 Jinja2 / Twig。

## 目录结构

```
templates/
└── default/               # 模板主题
    ├── layout.njk          # 布局（所有页面的基础）
    ├── index.njk           # 首页
    ├── articles.njk        # 文章列表
    ├── article-detail.njk  # 文章详情
    ├── products.njk        # 产品列表
    ├── page.njk            # 通用页面
    ├── 404.njk             # 404 页面
    ├── lottery.njk         # 抽奖页面
    ├── css/style.css       # 样式
    ├── member/             # 会员中心页面
    │   ├── index.njk
    │   ├── login.njk
    │   ├── register.njk
    │   ├── profile.njk
    │   ├── favorites.njk
    │   ├── points.njk
    │   ├── messages.njk
    │   └── inquiries.njk
    └── partials/           # 局部模板
        ├── header.njk
        ├── footer.njk
        └── cs-widget.njk   # 客服组件
```

## 布局 (layout.njk)

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{ title | default(site.name) }}{{ seo.title_suffix }}</title>
  <meta name="description" content="{{ description | default(site.description) }}">
  <link rel="stylesheet" href="/templates/default/css/style.css">
</head>
<body>
  {% include "partials/header.njk" %}

  <main>
    {% block content %}{% endblock %}
  </main>

  {% include "partials/footer.njk" %}
  {% include "partials/cs-widget.njk" %}
</body>
</html>
```

## 继承布局

```html
{# articles.njk #}
{% extends "layout.njk" %}

{% block content %}
<div class="articles">
  <h1>{{ title }}</h1>
  {% for article in articles %}
    <article>
      <h2><a href="/article/{{ article.slug }}">{{ article.title }}</a></h2>
      <p>{{ article.excerpt | truncate(200) }}</p>
      <time>{{ article.createdAt | date('YYYY-MM-DD') }}</time>
    </article>
  {% endfor %}

  {# 分页 #}
  <nav class="pagination">
    {% if pagination.page > 1 %}
      <a href="?page={{ pagination.page - 1 }}">上一页</a>
    {% endif %}
    <span>第 {{ pagination.page }} / {{ pagination.totalPages }} 页</span>
    {% if pagination.page < pagination.totalPages %}
      <a href="?page={{ pagination.page + 1 }}">下一页</a>
    {% endif %}
  </nav>
</div>
{% endblock %}
```

## 模板变量

### 全局变量

| 变量 | 说明 |
|------|------|
| `site` | 系统配置（`site.name`, `site.url`, `site.logo` 等） |
| `seo` | SEO 配置 |
| `user` | 当前登录用户（未登录为 null） |
| `navigations` | 导航列表 |
| `links` | 友情链接 |

### 页面特定变量

| 页面 | 变量 |
|------|------|
| 首页 | `page`, `articles`, `products` |
| 文章列表 | `articles`, `pagination`, `category` |
| 文章详情 | `article`, `relatedArticles` |
| 产品列表 | `products`, `pagination`, `categories` |
| 页面 | `page` |
| 会员中心 | `user`, `memberInfo` |

## 内置过滤器

| 过滤器 | 用法 | 说明 |
|--------|------|------|
| `date` | `{{ date \| date('YYYY-MM-DD') }}` | 日期格式化 |
| `truncate` | `{{ text \| truncate(100) }}` | 文本截断 |
| `default` | `{{ val \| default('默认值') }}` | 默认值 |
| `length` | `{{ arr \| length }}` | 长度 |
| `upper` | `{{ str \| upper }}` | 转大写 |
| `lower` | `{{ str \| lower }}` | 转小写 |
| `safe` | `{{ html \| safe }}` | 不转义（谨慎使用） |

## 条件渲染

```html
{% if user %}
  <span>欢迎, {{ user.nickname }}</span>
{% else %}
  <a href="/member/login">登录</a>
{% endif %}
```

## 循环

```html
{% for article in articles %}
  <article class="card">
    <h3>{{ loop.index }}. {{ article.title }}</h3>
    {% if loop.first %}<span class="badge">最新</span>{% endif %}
  </article>
{% else %}
  <p>暂无文章</p>
{% endfor %}
```

## 创建新主题

1. 在 `templates/` 下创建新目录（如 `templates/my-theme/`）
2. 复制 `default` 目录结构
3. 修改样式和布局
4. 在后台配置中切换主题

## 前端路由

模板路由由 `src/core/template/router.js` 处理：

| URL 模式 | 模板 | 数据 |
|----------|------|------|
| `/` | `index.njk` | 首页数据 |
| `/article/:slug` | `article-detail.njk` | 文章详情 |
| `/articles` | `articles.njk` | 文章列表 |
| `/articles/:category` | `articles.njk` | 分类文章 |
| `/products` | `products.njk` | 产品列表 |
| `/:slug` | `page.njk` | 自定义页面 |
| `/member/*` | `member/*.njk` | 会员页面 |
