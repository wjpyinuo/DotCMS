/**
 * Block 编辑器 — 共享类型
 *
 * PageBuilder 的内容块系统使用统一的 Block 数据结构。
 * 每个 Block 组件接收 BlockData prop，通过 emit('update', data) 回传更新。
 */

/** 通用内容块数据 */
export interface BlockData<T = Record<string, unknown>> {
  id: string
  type: string
  data: T
}

/** 各 Block 类型的数据定义 */
export interface HeroBlockData {
  title: string
  subtitle?: string
  ctaText?: string
  ctaLink?: string
  bgColor?: string
}

export interface TextBlockData {
  content: string
}

export interface HeadingBlockData {
  text: string
  level?: number
  align?: 'left' | 'center' | 'right'
}

export interface ImageBlockData {
  src: string
  alt?: string
  caption?: string
}

export interface HtmlBlockData {
  code: string
}

export interface SpacerBlockData {
  height: string
}

export interface DividerBlockData {
  style?: string
  color?: string
}

export interface ColumnsBlockData {
  count: number
  items: Array<{ content: string }>
}

/** Ant Design Input 变更事件 */
export interface InputChangeEvent {
  target: { value: string }
}
