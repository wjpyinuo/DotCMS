// 安装状态检查
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const INSTALLED_FLAG = path.join(ROOT, 'config/installed.json');

/**
 * 检查系统是否已安装
 */
export async function checkInstallation() {
  try {
    if (!fs.existsSync(INSTALLED_FLAG)) return false;
    const data = JSON.parse(fs.readFileSync(INSTALLED_FLAG, 'utf8'));
    return data.installed === true;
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
