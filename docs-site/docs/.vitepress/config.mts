import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'DotCMS',
  description: '企业级智能建站系统 — Hono + Nuxt + Vue 3 + Prisma',
  cleanUrls: true,

  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      link: '/',
      themeConfig: {
        nav: [
          { text: '指南', link: '/guide/' },
          { text: 'API', link: '/api/' },
          { text: '插件开发', link: '/plugin/' },
          { text: '部署', link: '/deploy/' },
        ],
        sidebar: {
          '/guide/': [
            {
              text: '快速开始',
              items: [
                { text: '简介', link: '/guide/' },
                { text: '安装', link: '/guide/installation' },
                { text: '项目结构', link: '/guide/structure' },
                { text: '开发指南', link: '/guide/development' },
                { text: '主题开发', link: '/guide/theme-development' },
              ],
            },
            {
              text: '核心概念',
              items: [
                { text: '多租户', link: '/guide/multi-tenant' },
                { text: '内容模型', link: '/guide/content-model' },
                { text: '权限系统', link: '/guide/permissions' },
              ],
            },
          ],
          '/api/': [
            {
              text: 'API 参考',
              items: [
                { text: '概述', link: '/api/' },
                { text: '认证', link: '/api/auth' },
                { text: '文章', link: '/api/articles' },
                { text: '分类', link: '/api/categories' },
                { text: '版本管理', link: '/api/versioning' },
              ],
            },
          ],
          '/plugin/': [
            {
              text: '插件开发',
              items: [
                { text: '概述', link: '/plugin/' },
                { text: '快速上手', link: '/plugin/quickstart' },
                { text: '开发指南', link: '/plugin/development' },
                { text: '钩子系统', link: '/plugin/hooks' },
                { text: '沙箱安全', link: '/plugin/sandbox' },
                { text: '配置规范', link: '/plugin/config' },
              ],
            },
          ],
          '/deploy/': [
            {
              text: '部署',
              items: [
                { text: 'Docker', link: '/deploy/' },
                { text: 'Kubernetes', link: '/deploy/kubernetes' },
                { text: 'Nginx 反向代理', link: '/deploy/nginx' },
                { text: '监控告警', link: '/deploy/monitoring' },
              ],
            },
          ],
        },
        socialLinks: [
          { icon: 'github', link: 'https://github.com/wjpyinuo/DotCMS' },
        ],
        footer: {
          message: 'DotCMS V4 — MIT License',
        },
      },
    },
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      themeConfig: {
        nav: [
          { text: 'Guide', link: '/en/guide/' },
          { text: 'API', link: '/en/api/' },
          { text: 'Plugins', link: '/en/plugin/' },
          { text: 'Deploy', link: '/en/deploy/' },
        ],
        sidebar: {
          '/en/guide/': [
            {
              text: 'Getting Started',
              items: [
                { text: 'Introduction', link: '/en/guide/' },
                { text: 'Installation', link: '/en/guide/installation' },
                { text: 'Project Structure', link: '/en/guide/structure' },
                { text: 'Development', link: '/en/guide/development' },
              ],
            },
            {
              text: 'Core Concepts',
              items: [
                { text: 'Multi-Tenant', link: '/en/guide/multi-tenant' },
                { text: 'Content Model', link: '/en/guide/content-model' },
                { text: 'Permissions', link: '/en/guide/permissions' },
              ],
            },
          ],
          '/en/api/': [
            {
              text: 'API Reference',
              items: [
                { text: 'Overview', link: '/en/api/' },
                { text: 'Authentication', link: '/en/api/auth' },
                { text: 'Articles', link: '/en/api/articles' },
                { text: 'Categories', link: '/en/api/categories' },
              ],
            },
          ],
          '/en/plugin/': [
            {
              text: 'Plugin Development',
              items: [
                { text: 'Overview', link: '/en/plugin/' },
                { text: 'Quick Start', link: '/en/plugin/quickstart' },
                { text: 'Hook System', link: '/en/plugin/hooks' },
                { text: 'Sandbox Security', link: '/en/plugin/sandbox' },
                { text: 'Config Spec', link: '/en/plugin/config' },
              ],
            },
          ],
          '/en/deploy/': [
            {
              text: 'Deployment',
              items: [
                { text: 'Docker', link: '/en/deploy/' },
                { text: 'Kubernetes', link: '/en/deploy/kubernetes' },
                { text: 'Nginx Proxy', link: '/en/deploy/nginx' },
                { text: 'Monitoring', link: '/en/deploy/monitoring' },
              ],
            },
          ],
        },
      },
    },
  },

  head: [
    ['meta', { name: 'theme-color', content: '#1677ff' }],
  ],
})
