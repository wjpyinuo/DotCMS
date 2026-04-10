import { seoRepository } from '../../repositories/seo.repository'
export class SeoService {
  async getSitemap() { return seoRepository.getSitemap() }
  async getRobotsTxt() { return seoRepository.getRobotsTxt() }
}
export const seoService = new SeoService()
