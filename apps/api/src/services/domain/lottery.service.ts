import { lotteryRepository } from '../../repositories/lottery.repository'
export class LotteryService {
  async list() { return lotteryRepository.findMany() }
  async getById(id: string) { return lotteryRepository.findById(id) }
  async create(data: Record<string, unknown>) { return lotteryRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return lotteryRepository.update(id, data) }
  async delete(id: string) { await lotteryRepository.delete(id) }
}
export const lotteryService = new LotteryService()
