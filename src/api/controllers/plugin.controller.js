// 插件管理控制器
import prisma from '../../database/prisma/client.js';
import { success, paginate } from '../../utils/response.js';
import { getHooks } from '../../core/plugins/index.js';


// ========== 插件管理 ==========

export async function listPlugins(req, res, next) {
  try {
    const plugins = await prisma.plugin.findMany({ orderBy: { createdAt: 'desc' } });
    const hooks = getHooks();
    res.json(success({ plugins, hooks }));
  } catch (err) { next(err); }
}

export async function togglePlugin(req, res, next) {
  try {
    const { id } = req.params;
    const plugin = await prisma.plugin.findUnique({ where: { id: Number(id) } });
    if (!plugin) return res.status(404).json({ code: 404, message: '插件不存在' });
    const updated = await prisma.plugin.update({
      where: { id: Number(id) },
      data: { isActive: !plugin.isActive },
    });
    res.json(success(updated, updated.isActive ? '已启用' : '已禁用'));
  } catch (err) { next(err); }
}

export async function updatePluginConfig(req, res, next) {
  try {
    const { id } = req.params;
    const { config } = req.body;
    const plugin = await prisma.plugin.update({
      where: { id: Number(id) },
      data: { config: JSON.stringify(config) },
    });
    res.json(success(plugin, '配置已更新'));
  } catch (err) { next(err); }
}

export async function removePlugin(req, res, next) {
  try {
    await prisma.plugin.delete({ where: { id: Number(req.params.id) } });
    res.json(success(null, '已删除'));
  } catch (err) { next(err); }
}

// ========== Webhook 管理 ==========

export async function listWebhooks(req, res, next) {
  try {
    const list = await prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(success(list));
  } catch (err) { next(err); }
}

export async function createWebhook(req, res, next) {
  try {
    const { name, url, secret, events } = req.body;
    if (!name || !url) return res.status(400).json({ code: 400, message: '名称和URL不能为空' });
    const wh = await prisma.webhook.create({
      data: {
        name,
        url,
        secret: secret || '',
        events: JSON.stringify(events || []),
      },
    });
    res.status(201).json(success(wh, '创建成功'));
  } catch (err) { next(err); }
}

export async function updateWebhook(req, res, next) {
  try {
    const { id } = req.params;
    const { name, url, secret, events, isActive } = req.body;
    const data = {};
    if (name !== undefined) data.name = name;
    if (url !== undefined) data.url = url;
    if (secret !== undefined) data.secret = secret;
    if (events !== undefined) data.events = JSON.stringify(events);
    if (isActive !== undefined) data.isActive = isActive;
    const wh = await prisma.webhook.update({ where: { id: Number(id) }, data });
    res.json(success(wh, '更新成功'));
  } catch (err) { next(err); }
}

export async function removeWebhook(req, res, next) {
  try {
    await prisma.webhook.delete({ where: { id: Number(req.params.id) } });
    res.json(success(null, '已删除'));
  } catch (err) { next(err); }
}

export async function testWebhook(req, res, next) {
  try {
    const { id } = req.params;
    const wh = await prisma.webhook.findUnique({ where: { id: Number(id) } });
    if (!wh) return res.status(404).json({ code: 404, message: 'Webhook 不存在' });

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const response = await fetch(wh.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Event': 'test',
        'X-Webhook-Secret': wh.secret || '',
      },
      body: JSON.stringify({ event: 'test', timestamp: new Date().toISOString(), data: { message: 'Webhook 测试' } }),
      signal: controller.signal,
    });

    clearTimeout(timeout);
    res.json(success({ status: response.status, ok: response.ok }, response.ok ? '测试成功' : '响应异常'));
  } catch (err) {
    res.json({ code: 500, message: '请求失败: ' + err.message });
  }
}
