// 安装状态检查
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const INSTALLED_FLAG = path.join(ROOT, 'config/installed.json');

/**
 * 检查系统是否已安装
 * 双重检查：文件标记 + 数据库管理员用户
 */
export async function checkInstallation() {
  try {
    // 检查文件标记
    if (!fs.existsSync(INSTALLED_FLAG)) return false;
    const data = JSON.parse(fs.readFileSync(INSTALLED_FLAG, 'utf8'));
    if (data.installed !== true) return false;

    // 二次确认：检查数据库中是否真的有管理员用户
    try {
      const { PrismaClient } = await import('@prisma/client');
      const prisma = new PrismaClient();
      const admin = await prisma.user.findFirst({
        where: { role: { isSystem: true } },
      });
      await prisma.$disconnect();
      return !!admin;
    } catch {
      // 数据库未初始化
      return false;
    }
  } catch {
    return false;
  }
}

/**
 * 标记为已安装
 */
export async function markInstalled(data = {}) {
  const configDir = path.join(ROOT, 'config');
  if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });

  fs.writeFileSync(INSTALLED_FLAG, JSON.stringify({
    installed: true,
    version: '1.0.0',
    installedAt: new Date().toISOString(),
    ...data,
  }, null, 2));
}

/**
 * 获取安装信息
 */
export function getInstallInfo() {
  try {
    if (!fs.existsSync(INSTALLED_FLAG)) return null;
    return JSON.parse(fs.readFileSync(INSTALLED_FLAG, 'utf8'));
  } catch {
    return null;
  }
}
