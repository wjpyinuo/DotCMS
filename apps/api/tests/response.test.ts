/**
 * 统一响应格式 helpers — 单元测试
 */
import { describe, it, expect } from "vitest"
import { success, created, paginate, listResponse, deleted } from "../src/utils/response"

describe("success()", () => {
  it("应返回 200 + 数据 + 默认消息", () => {
    const res = success({ id: 1 })
    expect(res.code).toBe(200)
    expect(res.message).toBe("操作成功")
    expect(res.data).toEqual({ id: 1 })
  })

  it("应接受自定义消息", () => {
    const res = success(null, "自定义成功消息")
    expect(res.message).toBe("自定义成功消息")
    expect(res.data).toBeNull()
  })

  it("应处理 null 数据", () => {
    const res = success(null)
    expect(res.data).toBeNull()
  })

  it("应处理数组数据", () => {
    const res = success([1, 2, 3])
    expect(res.data).toEqual([1, 2, 3])
  })

  it("应处理空对象", () => {
    const res = success({})
    expect(res.data).toEqual({})
  })
})

describe("created()", () => {
  it("应返回 201 + 数据 + 默认消息", () => {
    const res = created({ id: "new-id" })
    expect(res.code).toBe(201)
    expect(res.message).toBe("创建成功")
    expect(res.data).toEqual({ id: "new-id" })
  })

  it("应接受自定义消息", () => {
    const res = created(null, "文章已发布")
    expect(res.message).toBe("文章已发布")
  })
})

describe("paginate()", () => {
  it("应返回正确的分页结构", () => {
    const items = [{ id: 1 }, { id: 2 }]
    const res = paginate(items, 50, 1, 10)

    expect(res.code).toBe(200)
    expect(res.data.items).toEqual(items)
    expect(res.data.pagination).toEqual({
      total: 50,
      page: 1,
      pageSize: 10,
      totalPages: 5,
    })
  })

  it("应正确计算总页数（向上取整）", () => {
    const res = paginate([], 11, 1, 10)
    expect(res.data.pagination.totalPages).toBe(2)
  })

  it("应处理刚好整除的情况", () => {
    const res = paginate([], 20, 1, 10)
    expect(res.data.pagination.totalPages).toBe(2)
  })

  it("应处理空列表", () => {
    const res = paginate([], 0, 1, 10)
    expect(res.data.items).toEqual([])
    expect(res.data.pagination.total).toBe(0)
    expect(res.data.pagination.totalPages).toBe(0)
  })

  it("应处理最后一页不完整数据", () => {
    const items = [{ id: 1 }]
    const res = paginate(items, 21, 3, 10)
    expect(res.data.items).toEqual(items)
    expect(res.data.pagination.page).toBe(3)
    expect(res.data.pagination.totalPages).toBe(3)
  })

  it("应强制转换字符串页码为数字", () => {
    const res = paginate([], 100, "2" as any, "20" as any)
    expect(res.data.pagination.page).toBe(2)
    expect(res.data.pagination.pageSize).toBe(20)
    expect(res.data.pagination.totalPages).toBe(5)
  })

  it("应使用默认参数", () => {
    const res = paginate([], 25)
    expect(res.data.pagination.page).toBe(1)
    expect(res.data.pagination.pageSize).toBe(10)
    expect(res.data.pagination.totalPages).toBe(3)
  })
})

describe("listResponse()", () => {
  it("应返回列表 + 默认消息", () => {
    const items = [1, 2, 3]
    const res = listResponse(items)
    expect(res.code).toBe(200)
    expect(res.message).toBe("查询成功")
    expect(res.data).toEqual(items)
  })

  it("应接受自定义消息", () => {
    const res = listResponse([], "分类列表")
    expect(res.message).toBe("分类列表")
  })

  it("应处理空数组", () => {
    const res = listResponse([])
    expect(res.data).toEqual([])
  })
})

describe("deleted()", () => {
  it("应返回 200 + 默认消息", () => {
    const res = deleted()
    expect(res.code).toBe(200)
    expect(res.message).toBe("删除成功")
  })

  it("应接受自定义消息", () => {
    const res = deleted("文章已移至回收站")
    expect(res.message).toBe("文章已移至回收站")
  })
})

