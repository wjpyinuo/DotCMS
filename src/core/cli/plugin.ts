/**
 * Qidot CMS — 插件脚手架 CLI
 * 
 * node src/core/cli/plugin.ts create <name>
 * node src/core/cli/plugin.ts list
 * node src/core/cli/plugin.ts validate <name>
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..');
const PLUGINS_DIR = path.join(ROOT, 'src', 'plugins');

function toSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
}

function generateManifest(name: string): string {
  return JSON.stringify({
    name, slug: toSlug(name), version: '1.0.0',
    description: `${name} 插件`, author: '', main: 'index.js',
    hooks: [], dependencies: [],
  }, null, 2);
}

function generateIndex(name: string): string {
  const slug = toSlug(name);
  return `/**
 * ${name} 插件
 * @param {import('../../types/index.js').PluginContext} ctx
 */
export default {
  async install({ hook, trigger, logger, config }) {
    // hook('article.create', '${slug}', async (data, ctx) => {
    //   logger.info('[${name}] 文章创建:', data.title);
    //   return data;
    // });
    logger.info('[${name}] 插件已加载');
  },
};
`;
}

function generateReadme(name: string): string {
  return `# ${name}\n\n> Qidot CMS 插件\n\n## 安装\n将此目录复制到 \`src/plugins/\` 下即可。\n\n## 钩子事件\n在 \`src/core/events.ts\` 中查看所有可用的钩子事件（50+ 个）。\n`;
}

function generateTest(name: string): string {
  return `import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('${name} 插件', () => {
  it('应该正确导出 install 方法', async () => {
    const plugin = await import('./index.js');
    assert.equal(typeof plugin.default.install, 'function');
  });
});
`;
}

function createPlugin(name: string): void {
  if (!name) { console.error('❌ 请提供插件名称'); process.exit(1); }
  const slug = toSlug(name);
  const pluginDir = path.join(PLUGINS_DIR, slug);
  if (fs.existsSync(pluginDir)) { console.error(`❌ 插件目录已存在: ${pluginDir}`); process.exit(1); }

  fs.mkdirSync(pluginDir, { recursive: true });
  fs.writeFileSync(path.join(pluginDir, 'plugin.json'), generateManifest(name), 'utf-8');
  fs.writeFileSync(path.join(pluginDir, 'index.js'), generateIndex(name), 'utf-8');
  fs.writeFileSync(path.join(pluginDir, 'README.md'), generateReadme(name), 'utf-8');
  fs.writeFileSync(path.join(pluginDir, 'index.test.js'), generateTest(name), 'utf-8');

  console.log(`\n✅ 插件 "${name}" 已创建！\n📁 ${pluginDir}\n├── plugin.json\n├── index.js\n├── index.test.js\n└── README.md\n`);
}

function listPlugins(): void {
  if (!fs.existsSync(PLUGINS_DIR)) { console.log('📁 没有安装任何插件'); return; }
  const entries = fs.readdirSync(PLUGINS_DIR, { withFileTypes: true }).filter(e => e.isDirectory());
  if (entries.length === 0) { console.log('📁 没有安装任何插件'); return; }

  console.log(`\n📦 已安装插件 (${entries.length} 个):\n`);
  for (const plugin of entries) {
    const manifestPath = path.join(PLUGINS_DIR, plugin.name, 'plugin.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        const hooks = manifest.hooks?.length ? ` [${manifest.hooks.join(', ')}]` : '';
        console.log(`  📌 ${manifest.name} v${manifest.version}${hooks}`);
        if (manifest.description) console.log(`     ${manifest.description}`);
      } catch { console.log(`  ⚠️  ${plugin.name} (manifest 解析失败)`); }
    } else {
      console.log(`  ⚠️  ${plugin.name} (缺少 plugin.json)`);
    }
  }
  console.log('');
}

function validatePlugin(name: string): void {
  if (!name) { console.error('❌ 请提供插件名称'); process.exit(1); }
  const slug = toSlug(name);
  const pluginDir = path.join(PLUGINS_DIR, slug);
  if (!fs.existsSync(pluginDir)) { console.error(`❌ 插件不存在: ${pluginDir}`); process.exit(1); }

  const issues: string[] = [];
  if (!fs.existsSync(path.join(pluginDir, 'plugin.json'))) issues.push('缺少必要文件: plugin.json');
  if (!fs.existsSync(path.join(pluginDir, 'index.js'))) issues.push('缺少必要文件: index.js');

  const manifestPath = path.join(pluginDir, 'plugin.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      if (!manifest.name) issues.push('plugin.json 缺少 name 字段');
      if (!manifest.slug) issues.push('plugin.json 缺少 slug 字段');
      if (!manifest.version) issues.push('plugin.json 缺少 version 字段');
    } catch { issues.push('plugin.json 格式无效'); }
  }

  if (issues.length === 0) console.log(`✅ 插件 "${name}" 校验通过`);
  else { console.log(`⚠️  发现 ${issues.length} 个问题:`); issues.forEach(i => console.log(`  - ${i}`)); process.exit(1); }
}

const args = process.argv.slice(2);
const command = args[0];
const pluginName = args[1];

switch (command) {
  case 'create': createPlugin(pluginName ?? ''); break;
  case 'list': listPlugins(); break;
  case 'validate': validatePlugin(pluginName ?? ''); break;
  default:
    console.log(`\nQidot CMS 插件管理 CLI\n\n用法:\n  tsx src/core/cli/plugin.ts create <name>\n  tsx src/core/cli/plugin.ts list\n  tsx src/core/cli/plugin.ts validate <name>\n`);
}
