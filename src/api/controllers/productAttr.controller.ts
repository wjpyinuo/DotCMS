// 产品属性控制器
import prisma from '../../database/prisma/client.js';
import { success } from '../../utils/response.js';


import { AppError } from '../../core/app-error.js';
export async function list(req, res, next) {
  try {
    const attrs = await prisma.productAttribute.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    res.json(success(attrs));
  } catch (err) { next(err); }
}

export async function create(req, res, next) {
  try {
    const { name, type = 'select', values = [], isFilter = false, isSku = false, sortOrder = 0 } = req.body;
    const attr = await prisma.productAttribute.create({
      data: {
        name,
        type,
        values: JSON.stringify(values),
        isFilter: Boolean(isFilter),
        isSku: Boolean(isSku),
        sortOrder: Number(sortOrder),
      },
    });
    res.status(201).json(success(attr, '创建成功'));
  } catch (err) { next(err); }
}

export async function update(req, res, next) {
  try {
    const { id } = req.params;
    const { name, type, values, isFilter, isSku, sortOrder } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (type !== undefined) data.type = type;
    if (values !== undefined) data.values = JSON.stringify(values);
    if (isFilter !== undefined) data.isFilter = Boolean(isFilter);
    if (isSku !== undefined) data.isSku = Boolean(isSku);
    if (sortOrder !== undefined) data.sortOrder = Number(sortOrder);

    const attr = await prisma.productAttribute.update({ where: { id }, data });
    res.json(success(attr, '更新成功'));
  } catch (err) { next(err); }
}

export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    await prisma.productAttribute.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
