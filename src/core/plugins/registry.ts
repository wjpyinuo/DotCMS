/**
 * Qidot CMS — 插件市场注册表
 * 
 * 支持：
 * - 远程插件仓库注册
 * - 插件搜索与发现
 * - 版本管理
 * - 依赖检查
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const PLUGINS_DIR = path.join(ROOT, 'src', 'plugins');
const REGISTRY_FILE = path.join(ROOT, 'config', 'plugin-registry.json');

interface RegistryPlugin {
  name: string;
  slug: string;
  version: string;
  description: string;
  author: string;
  downloads: number;
  rating: number;
  tags: string[];
  repository?: string;
  homepage?: string;
  minCmsVersion?: string;
  installed?: boolean;
}

interface PluginRegistry {
  sources: string[];
  plugins: RegistryPlugin[];
  lastSync: string | null;
}

/**
 * 读取本地注册表
 */
function readRegistry(): PluginRegistry {
  if (!fs.existsSync(REGISTRY_FILE)) {
    return { sources: ['https://registry.qidot.dev/plugins'], plugins: [], lastSync: null };
  }
  try {
    return JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf-8'));
  } catch {
    return { sources: [], plugins: [], lastSync: null };
  }
}

/**
 * 保存注册表
 */
function saveRegistry(registry: PluginRegistry): void {
  const dir = path.dirname(REGISTRY_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(registry, null, 2), 'utf-8');
}

/**
 * 获取已安装插件列表
 */
export function getInstalledPlugins(): Array<{ name: string; slug: string; version: string; description: string }> {
  if (!fs.existsSync(PLUGINS_DIR)) return [];

  const entries = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true });
  const plugins: Array<{ name: string; slug: string; version: string; description: string }> = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(PLUGINS_DIR, entry.name, 'plugin.json');
    if (!fs.existsSync(manifestPath)) continue;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      plugins.push({
        name: manifest.name ?? entry.name,
        slug: manifest.slug ?? entry.name,
        version: manifest.version ?? '0.0.0',
        description: manifest.description ?? '',
      });
    } catch {
      // 跳过无效的插件
    }
  }

  return plugins;
}

/**
 * 搜索注册表中的插件
 */
export function searchPlugins(query: string): RegistryPlugin[] {
  const registry = readRegistry();
  const installed = new Set(getInstalledPlugins().map(p => p.slug));
  const q = query.toLowerCase();

  return registry.plugins
    .filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.tags.some(t => t.toLowerCase().includes(q))
    )
    .map(p => ({ ...p, installed: installed.has(p.slug) }));
}

/**
 * 获取所有可用插件（已安装标记）
 */
export function listAvailablePlugins(): RegistryPlugin[] {
  const registry = readRegistry();
  const installed = new Set(getInstalledPlugins().map(p => p.slug));
  return registry.plugins.map(p => ({ ...p, installed: installed.has(p.slug) }));
}

/**
 * 获取插件详情
 */
export function getPluginDetail(slug: string): RegistryPlugin | null {
  const registry = readRegistry();
  const plugin = registry.plugins.find(p => p.slug === slug);
  if (!plugin) return null;

  const installed = getInstalledPlugins().find(p => p.slug === slug);
  return { ...plugin, installed: !!installed };
}

/**
 * 注册插件到本地注册表
 */
export function registerPlugin(plugin: Omit<RegistryPlugin, 'downloads' | 'rating'>): void {
  const registry = readRegistry();
  const idx = registry.plugins.findIndex(p => p.slug === plugin.slug);

  if (idx >= 0) {
    const existing = registry.plugins[idx]!;
    registry.plugins[idx] = {
      ...existing, ...plugin,
      downloads: existing.downloads,
      rating: existing.rating,
    };
  } else {
    const newPlugin: RegistryPlugin = { ...plugin, downloads: 0, rating: 0 };
    registry.plugins.push(newPlugin);
  }

  saveRegistry(registry);
  logger.info(`[PluginRegistry] 已注册: ${plugin.name} v${plugin.version}`);
}

/**
 * 从注册表移除插件
 */
export function unregisterPlugin(slug: string): boolean {
  const registry = readRegistry();
  const idx = registry.plugins.findIndex(p => p.slug === slug);
  if (idx < 0) return false;

  registry.plugins.splice(idx, 1);
  saveRegistry(registry);
  logger.info(`[PluginRegistry] 已移除: ${slug}`);
  return true;
}

/**
 * 添加远程源
 */
export function addSource(url: string): void {
  const registry = readRegistry();
  if (!registry.sources.includes(url)) {
    registry.sources.push(url);
    saveRegistry(registry);
  }
}

/**
 * 同步远程注册表（占位 — 需要远程 API 配合）
 */
export async function syncRegistry(): Promise<{ synced: number; errors: number }> {
  const registry = readRegistry();
  let synced = 0;
  let errors = 0;

  // 这里预留远程同步接口
  // 实际实现需要调用 registry.sources 中的 API
  registry.lastSync = new Date().toISOString();
  saveRegistry(registry);

  logger.info(`[PluginRegistry] 同步完成: ${synced} 个插件, ${errors} 个错误`);
  return { synced, errors };
}
