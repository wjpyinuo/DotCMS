/**
 * DotCMS Admin — Design Tokens
 *
 * 统一的设计系统 Token，同时供 UnoCSS 和 Ant Design 使用。
 * 修改这里即可全局更新设计语言。
 */
import { defineConfig, presetUno, presetAttributify, presetIcons } from 'unocss'

export default defineConfig({
  presets: [
    presetUno(),
    presetAttributify(),
    presetIcons({
      scale: 1.2,
      extraProperties: { 'display': 'inline-block', 'vertical-align': 'middle' },
    }),
  ],

  // ===== Design Tokens =====
  theme: {
    colors: {
      // 主色
      primary: {
        50: '#eff6ff',
        100: '#dbeafe',
        200: '#bfdbfe',
        300: '#93c5fd',
        400: '#60a5fa',
        500: '#3b82f6',
        600: '#2563eb',
        700: '#1d4ed8',
        800: '#1e40af',
        900: '#1e3a8a',
      },
      // 语义色
      success: '#10b981',
      warning: '#f59e0b',
      danger: '#ef4444',
      info: '#3b82f6',
      // 中性色
      surface: '#ffffff',
      'surface-secondary': '#f8fafc',
      'surface-tertiary': '#f1f5f9',
      border: '#e2e8f0',
      'border-light': '#f1f5f9',
      text: '#0f172a',
      'text-secondary': '#475569',
      'text-tertiary': '#94a3b8',
    },
    fontFamily: {
      sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      mono: "'JetBrains Mono', 'Fira Code', monospace",
    },
    borderRadius: {
      DEFAULT: '8px',
      sm: '4px',
      md: '8px',
      lg: '12px',
      xl: '16px',
    },
    boxShadow: {
      sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
      DEFAULT: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
      md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
      lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
    },
    spacing: {
      // 4px base scale
      '0.5': '2px',
      '1': '4px',
      '1.5': '6px',
      '2': '8px',
      '2.5': '10px',
      '3': '12px',
      '3.5': '14px',
      '4': '16px',
      '5': '20px',
      '6': '24px',
      '8': '32px',
      '10': '40px',
      '12': '48px',
      '16': '64px',
    },
  },

  // ===== 快捷类 =====
  shortcuts: {
    // 按钮
    'btn': 'px-4 py-2 rounded-md font-medium text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
    'btn-primary': 'btn bg-primary-500 text-white hover:bg-primary-600 active:bg-primary-700',
    'btn-secondary': 'btn bg-surface-secondary text-text border border-border hover:bg-surface-tertiary',
    'btn-danger': 'btn bg-danger text-white hover:opacity-90',
    'btn-ghost': 'btn bg-transparent text-text-secondary hover:bg-surface-tertiary',
    'btn-sm': 'px-3 py-1.5 text-xs rounded-sm',
    'btn-lg': 'px-6 py-3 text-base rounded-lg',

    // 卡片
    'card': 'bg-surface rounded-lg border border-border shadow-sm',
    'card-hover': 'card transition-shadow hover:shadow-md',

    // 输入框
    'input': 'w-full px-3 py-2 rounded-md border border-border bg-surface text-sm transition-colors focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500/20',

    // 表格
    'table-header': 'px-4 py-3 text-left text-xs font-medium text-text-secondary uppercase tracking-wider bg-surface-secondary',
    'table-cell': 'px-4 py-3 text-sm text-text border-t border-border-light',

    // 徽标
    'badge': 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
    'badge-success': 'badge bg-success/10 text-success',
    'badge-warning': 'badge bg-warning/10 text-warning',
    'badge-danger': 'badge bg-danger/10 text-danger',
    'badge-info': 'badge bg-info/10 text-info',
  },
})
