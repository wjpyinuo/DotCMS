import { roleRepository } from '../../repositories/role.repository'
export class RoleService {
  async list() { return roleRepository.findMany() }
  async create(data: Record<string, unknown>) { return roleRepository.create(data) }
  async update(id: string, data: Record<string, unknown>) { return roleRepository.update(id, data) }
  async delete(id: string) { await roleRepository.delete(id) }
  async getPermissions(roleId: string) { return roleRepository.getPermissions(roleId) }
  async setPermissions(roleId: string, permissionIds: string[]) { return roleRepository.setPermissions(roleId, permissionIds) }
}
export const roleService = new RoleService()
