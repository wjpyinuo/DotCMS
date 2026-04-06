// 导航菜单控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const { location } = req.query;
    const where = {};
    if (location) where.location = location;

    const navs = await prisma.navigation.findMany({ where, orderBy: { createdAt: 'asc' } });
    res.json(success(navs));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, items } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (items !== undefined) data.items = JSON.stringify(items);

    const nav = await prisma.navigation.update({ where: { id }, data });
    res.json(success(nav, '更新成功'));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { name, location = 'header', items = [] } = req.body;
    const nav = await prisma.navigation.create({
      data: { name, location, items: JSON.stringify(items) },
    });
    res.status(201).json(success(nav, '创建成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.navigation.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
