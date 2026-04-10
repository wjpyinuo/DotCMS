import { dashboardRepository } from '../../repositories/dashboard.repository'
export class DashboardService {
  async getStats() { return dashboardRepository.getStats() }
}
export const dashboardService = new DashboardService()
