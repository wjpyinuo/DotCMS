import { customerServiceRepository } from '../../repositories/customer-service.repository'
export class CustomerServiceSvc {
  async list() { return customerServiceRepository.findMany() }
  async create(data: Record<string, unknown>) { return customerServiceRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return customerServiceRepository.update(id, data) }
  async delete(id: string) { await customerServiceRepository.delete(id) }
}
export const customerServiceSvc = new CustomerServiceSvc()
