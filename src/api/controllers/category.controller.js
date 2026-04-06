// 分类控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const { type } = req.query;
    const where = {};
    if (type) where.type = type;

    const categories = await prisma.category.findMany({
      where,
      include: { _count: { select: { articles: true } } },
      orderBy: { sortOrder: 'asc' },
    });

    // 构建树形结构
    const tree = buildTree(categories);
    res.json(success(tree));
  } catch (err) { next(err); }
}

function buildTree(items, parentId = null) {
  return items
    .filter(item => item.parentId === parentId)
    .map(item => ({
      ...item,
      children: buildTree(items, item.id),
    }));
}

export async function create(req, res, next) {
  try {
    const { name, slug, description = '', cover = '', parentId, sortOrder = 0, type = 'article' } = req.body;
    const category = await prisma.category.create({
      data: { name, slug, description, cover, parentId: parentId || null, sortOrder: Number(sortOrder), type },
    });
    res.status(201).json(success(category, '创建成功'));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, slug, description, cover, parentId, sortOrder, type } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (slug !== undefined) data.slug = slug;
    if (description !== undefined) data.description = description;
    if (cover !== undefined) data.cover = cover;
    if (parentId !== undefined) data.parentId = parentId || null;
    if (sortOrder !== undefined) data.sortOrder = Number(sortOrder);
    if (type !== undefined) data.type = type;

    const category = await prisma.category.update({ where: { id }, data });
    res.json(success(category, '更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    // 检查子分类
    const children = await prisma.category.count({ where: { parentId: id } });
    if (children > 0) {
      throw AppError.badRequest('请先删除子分类');
    }
    await prisma.category.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
