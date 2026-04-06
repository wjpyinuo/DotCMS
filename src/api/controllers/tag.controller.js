// 标签控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const tags = await prisma.tag.findMany({
      include: { _count: { select: { articles: true } } },
      orderBy: { name: 'asc' },
    });
    res.json(success(tags));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { name } = req.body;
    const slug = name.toLowerCase().replace(/\s+/g, '-');
    const tag = await prisma.tag.create({ data: { name, slug } });
    res.status(201).json(success(tag, '创建成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.tag.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
