import { describe, it, expect } from 'vitest'
import { success, created, paginate, listResponse, deleted } from '../../src/utils/response'

describe('response helpers', () => {
  it('success 返回 200 + data', () => {
    const res = success({ id: 1 })
    expect(res.code).toBe(200)
    expect(res.data).toEqual({ id: 1 })
    expect(res.message).toBe('操作成功')
  })

  it('success 支持自定义消息', () => {
    const res = success(null, '登录成功')
    expect(res.message).toBe('登录成功')
  })

  it('success 无参数返回 null data', () => {
    const res = success()
    expect(res.data).toBeNull()
  })

  it('created 返回 201', () => {
    const res = created({ id: 1 })
    expect(res.code).toBe(201)
    expect(res.message).toBe('创建成功')
  })

  it('paginate 返回正确的分页结构', () => {
    const items = [1, 2, 3]
    const res = paginate(items, 100, 2, 10)
    expect(res.code).toBe(200)
    expect(res.data.items).toEqual(items)
    expect(res.data.pagination.total).toBe(100)
    expect(res.data.pagination.page).toBe(2)
    expect(res.data.pagination.pageSize).toBe(10)
    expect(res.data.pagination.totalPages).toBe(10)
  })

  it('paginate 计算 totalPages 正确（向上取整）', () => {
    const res = paginate([], 11, 1, 10)
    expect(res.data.pagination.totalPages).toBe(2)
  })

  it('paginate 默认分页参数', () => {
    const res = paginate([], 0)
    expect(res.data.pagination.page).toBe(1)
    expect(res.data.pagination.pageSize).toBe(10)
  })

  it('listResponse 返回 200 + 数组', () => {
    const items = [{ id: 1 }]
    const res = listResponse(items)
    expect(res.code).toBe(200)
    expect(res.data).toEqual(items)
  })

  it('deleted 返回 200 + 默认消息', () => {
    const res = deleted()
    expect(res.code).toBe(200)
    expect(res.message).toBe('删除成功')
  })
})
