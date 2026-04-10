import { revisionRepository } from '../../repositories/revision.repository'
export class RevisionService {
  async list(articleId: string) { return revisionRepository.findByArticle(articleId) }
  async rollback(id: string) { return revisionRepository.rollback(id) }
}
export const revisionService = new RevisionService()
