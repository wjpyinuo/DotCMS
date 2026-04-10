import { describe, it, expect } from 'vitest'
import { filterMenus, MENU_CONFIG } from '../router/permissions'

describe('permissions - filterMenus', () => {
  it('超级管理员应看到所有菜单', () => {
    const result = filterMenus(MENU_CONFIG, ['*'])
    expect(result.length).toBe(MENU_CONFIG.length)
  })

  it('无权限用户只看到无权限要求的菜单', () => {
    const result = filterMenus(MENU_CONFIG, [])
    const noPermMenus = MENU_CONFIG.filter(m => !m.permissions || m.permissions.length === 0)
    expect(result.length).toBe(noPermMenus.length)
  })

  it('有 article:* 权限应看到内容管理菜单', () => {
    const result = filterMenus(MENU_CONFIG, ['article:*'])
    const contentMenu = result.find(m => m.key === 'content')
    expect(contentMenu).toBeDefined()
    expect(contentMenu!.children?.some(c => c.key === 'articles')).toBe(true)
  })

  it('有 config:* 权限应看到系统管理菜单', () => {
    const result = filterMenus(MENU_CONFIG, ['config:*'])
    const systemMenu = result.find(m => m.key === 'system')
    expect(systemMenu).toBeDefined()
  })

  it('有 member:* 权限应看到会员菜单', () => {
    const result = filterMenus(MENU_CONFIG, ['member:*'])
    expect(result.some(m => m.key === 'member')).toBe(true)
  })

  it('权限不匹配时应过滤掉对应菜单', () => {
    const result = filterMenus(MENU_CONFIG, ['article:*'])
    expect(result.some(m => m.key === 'system')).toBe(false)
    expect(result.some(m => m.key === 'member')).toBe(false)
  })

  it('父菜单下所有子菜单被过滤时，父菜单也应被移除', () => {
    const result = filterMenus(MENU_CONFIG, ['dashboard'])
    const contentMenu = result.find(m => m.key === 'content')
    // content 菜单需要 article:*/page:*/category:*/media:* 权限
    // 仅 dashboard 权限不应看到 content 菜单
    expect(contentMenu).toBeUndefined()
  })
})
