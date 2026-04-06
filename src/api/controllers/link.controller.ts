// 友情链接控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const links = await prisma.link.findMany({
      where: { status: 1 },
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(links));
  } catch (err) { next(err); }
}

export async function listAll(req, res, next) {
  try {
    const links = await prisma.link.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(links));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { name, url, logo = '', sortOrder = 0 } = req.body;
    const link = await prisma.link.create({
      data: { name, url, logo, sortOrder: Number(sortOrder) },
    });
    res.status(201).json(success(link, '创建成功'));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, url, logo, sortOrder, status } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (url !== undefined) data.url = url;
    if (logo !== undefined) data.logo = logo;
    if (sortOrder !== undefined) data.sortOrder = Number(sortOrder);
    if (status !== undefined) data.status = Number(status);

    const link = await prisma.link.update({ where: { id: Number(id) }, data });
    res.json(success(link, '更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.link.delete({ where: { id: Number(id) } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
