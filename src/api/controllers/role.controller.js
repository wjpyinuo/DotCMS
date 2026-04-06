// 角色权限控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const roles = await prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(success(roles));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { name, description, permissions = [] } = req.body;
    const role = await prisma.role.create({
      data: {
        name,
        description: description || '',
        permissions: JSON.stringify(permissions),
      },
    });
    res.status(201).json(success(role, '创建成功'));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, description, permissions } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (description !== undefined) data.description = description;
    if (permissions !== undefined) data.permissions = JSON.stringify(permissions);

    const role = await prisma.role.update({ where: { id }, data });
    res.json(success(role, '更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    const role = await prisma.role.findUnique({ where: { id } });
    if (role?.isSystem) {
      throw AppError.badRequest('系统角色不能删除');
    }
    await prisma.role.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
