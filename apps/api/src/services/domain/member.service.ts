import { memberRepository } from '../../repositories/member.repository'
export class MemberService {
  async list(page: number, pageSize = 20) {
    const [items, total] = await Promise.all([
      memberRepository.findMany({}, (page - 1) * pageSize, pageSize),
      memberRepository.count({}),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }
  async getById(id: string) { return memberRepository.findById(id) }
  async update(id: string, data: Record<string, unknown>) { return memberRepository.update(id, data) }
  async delete(id: string) { await memberRepository.delete(id) }
}
export const memberService = new MemberService()
