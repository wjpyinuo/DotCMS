// 系统配置控制器
import { success } from '../../utils/response.js';
import { getAllConfigs, setConfigs, getConfigsByGroup } from '../../core/config.js';
import { getDomains, addDomain, removeDomain } from '../../core/security/domain.js';

import { AppError } from '../../core/app-error.js';
/**
 * 获取所有配置
 */
export async function getAll(req, res, next) {
  try {
    const configs = await getAllConfigs();
    // 隐藏敏感字段
    const safe = { ...configs };
    if (safe['security.encryption_key']) safe['security.encryption_key'] = '******';
    if (safe['security.jwt_secret']) safe['security.jwt_secret'] = '******';
    if (safe['mail.pass']) safe['mail.pass'] = safe['mail.pass'] ? '******' : '';
    res.json(success(safe));
  } catch (err) { next(err); }
}

/**
 * 按分组获取配置
 */
export async function getByGroup(req, res, next) {
  try {
    const { group } = req.params;
    const configs = await getConfigsByGroup(group);
    res.json(success(configs));
  } catch (err) { next(err); }
}

/**
 * 更新配置
 */
export async function update(req, res, next) {
  try {
    const configs = req.body;
    // 过滤敏感字段
    const protectedFields = ['security.encryption_key', 'security.jwt_secret'];
    for (const field of protectedFields) {
      if (configs[field] === '******') delete configs[field];
    }

    await setConfigs(configs);
    res.json(success(null, '配置更新成功'));
  } catch (err) { next(err); }
}

/**
 * 域名绑定列表
 */
export async function domainList(req, res, next) {
  try {
    const domains = await getDomains();
    res.json(success(domains));
  } catch (err) { next(err); }
}

/**
 * 添加域名
 */
export async function addDomainHandler(req, res, next) {
  try {
    const { domain, isMain } = req.body;
    const result = await addDomain(domain, isMain);
    res.status(201).json(success(result, '添加成功'));
  } catch (err) { next(err); }
}

/**
 * 删除域名
 */
export async function removeDomainHandler(req, res, next) {
  try {
    const { id } = req.params;
    await removeDomain(Number(id));
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
