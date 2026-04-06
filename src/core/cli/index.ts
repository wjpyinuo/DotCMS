#!/usr/bin/env node
/**
 * Qidot CMS CLI 工具
 *
 * 用法：
 *   node src/core/cli/index.js make:model Article
 *   node src/core/cli/index.js make:controller Article
 *   node src/core/cli/index.js make:migration add_xxx_to_articles
 *   node src/core/cli/index.js make:all Product      # 同时生成 model + controller
 *   node src/core/cli/index.js db:migrate            # 执行数据库迁移
 *   node src/core/cli/index.js db:seed               # 种子数据
 *   node src/core/cli/index.js cache:clear           # 清除缓存
 *   node src/core/cli/index.js queue:start           # 启动队列消费者
 *   node src/core/cli/index.js info                  # 系统信息
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

const [,, command, ...args] = process.argv;

// ---- 颜色输出 ----
const c = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

// ---- 模板 ----

function modelTemplate(name) {
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  return `/**
 * ${name} Model
 */
import { BaseModel } from './BaseModel.js';

export class ${name}Model extends BaseModel {
  constructor() {
    super('${lower}', '${name}');
  }

  // 在此添加业务查询方法
}

export const ${lower}Model = new ${name}Model();
`;
}

function controllerTemplate(name) {
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  return `/**
 * ${name} 控制器
 */
import { ${lower}Model } from '../../models/${name}Model.js';
import { success, paginate } from '../../utils/response.js';
import { AppError } from '../../core/app-error.js';

/**
 * 列表
 */
export async function list(req, res, next) {
  try {
    const { page = 1, pageSize = 20 } = req.query;
    const result = await ${lower}Model.paginate({}, { page, pageSize });
    res.json(paginate(result.list, result.pagination.total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 详情
 */
export async function detail(req, res, next) {
  try {
    const record = await ${lower}Model.findOrFail(req.params.id);
    res.json(success(record));
  } catch (err) { next(err); }
}

/**
 * 创建
 */
export async function create(req, res, next) {
  try {
    const record = await ${lower}Model.create(req.body);
    res.status(201).json(success(record, '创建成功'));
  } catch (err) { next(err); }
}

/**
 * 更新
 */
export async function update(req, res, next) {
  try {
    const record = await ${lower}Model.update(req.params.id, req.body);
    res.json(success(record, '更新成功'));
  } catch (err) { next(err); }
}

/**
 * 删除
 */
export async function remove(req, res, next) {
  try {
    await ${lower}Model.delete(req.params.id);
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
`;
}

function migrationTemplate(name) {
  const timestamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `-- Migration: ${name}
-- Created: ${new Date().toISOString()}
-- 
-- 使用 prisma migrate 管理：
--   npx prisma migrate dev --name ${name}
--   npx prisma migrate deploy
--
-- 或者修改 schema.prisma 后运行：
--   npx prisma db push
`;
}

// ---- 命令处理 ----

const commands = {
  /**
   * 生成 Model
   */
  'make:model': () => {
    const name = args[0];
    if (!name) return console.log(c.red('用法: qidot make:model ModelName'));

    const filePath = path.join(ROOT, 'src/models', `${name}Model.js`);
    if (fs.existsSync(filePath)) {
      return console.log(c.red(`Model 已存在: ${filePath}`));
    }

    fs.writeFileSync(filePath, modelTemplate(name));
    console.log(c.green(`✅ Model 已生成: src/models/${name}Model.js`));
  },

  /**
   * 生成 Controller
   */
  'make:controller': () => {
    const name = args[0];
    if (!name) return console.log(c.red('用法: qidot make:controller ControllerName'));

    const filePath = path.join(ROOT, 'src/api/controllers', `${name.toLowerCase()}.controller.js`);
    if (fs.existsSync(filePath)) {
      return console.log(c.red(`Controller 已存在: ${filePath}`));
    }

    fs.writeFileSync(filePath, controllerTemplate(name));
    console.log(c.green(`✅ Controller 已生成: src/api/controllers/${name.toLowerCase()}.controller.js`));
  },

  /**
   * 同时生成 Model + Controller
   */
  'make:all': () => {
    const name = args[0];
    if (!name) return console.log(c.red('用法: qidot make:all ModelName'));
    commands['make:model']();
    commands['make:controller']();
    console.log(c.cyan(`\n📝 别忘了：`));
    console.log(c.cyan(`   1. 在 schema.prisma 中定义 ${name} 模型`));
    console.log(c.cyan(`   2. 在 routes/index.js 中注册路由`));
  },

  /**
   * 生成迁移说明
   */
  'make:migration': () => {
    const name = args[0];
    if (!name) return console.log(c.red('用法: qidot make:migration migration_name'));

    const dir = path.join(ROOT, 'prisma/migrations');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const filePath = path.join(dir, `${name}.sql`);
    fs.writeFileSync(filePath, migrationTemplate(name));
    console.log(c.green(`✅ 迁移文件已生成: prisma/migrations/${name}.sql`));
    console.log(c.yellow('⚠️  推荐直接修改 schema.prisma 后使用 prisma migrate'));
  },

  /**
   * 执行数据库迁移
   */
  'db:migrate': () => {
    console.log(c.cyan('执行数据库迁移...'));
    try {
      execSync('npx prisma migrate deploy', { cwd: ROOT, stdio: 'inherit' });
      console.log(c.green('✅ 迁移完成'));
    } catch {
      console.log(c.yellow('⚠️  prisma migrate 不可用，使用 db push'));
      execSync('npx prisma db push', { cwd: ROOT, stdio: 'inherit' });
    }
  },

  /**
   * 种子数据
   */
  'db:seed': () => {
    console.log(c.cyan('写入种子数据...'));
    execSync('node src/database/seed.js', { cwd: ROOT, stdio: 'inherit' });
  },

  /**
   * 清除缓存
   */
  'cache:clear': async () => {
    const { cache } = await import('../cache/index.js');
    await cache.init();
    await cache.flush();
    console.log(c.green('✅ 缓存已清除'));
  },

  /**
   * 系统信息
   */
  'info': async () => {
    const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true })
      .filter(f => f.endsWith('.js'));
    
    console.log(c.bold('\n📊 Qidot CMS 系统信息\n'));
    console.log(`  版本:     2.0.0`);
    console.log(`  Node:     ${process.version}`);
    console.log(`  源码文件: ${files.length} 个`);
    console.log(`  目录:     ${ROOT}`);

    const modules = ['models', 'core/events', 'core/container', 'core/cache', 'core/queue'];
    console.log(c.bold('\n  模块状态:'));
    for (const mod of modules) {
      const exists = fs.existsSync(path.join(ROOT, 'src', mod + '.js')) ||
                     fs.existsSync(path.join(ROOT, 'src', mod, 'index.js'));
      console.log(`    ${exists ? '✅' : '❌'} ${mod}`);
    }
    console.log('');
  },

  /**
   * 帮助
   */
  'help': () => {
    console.log(c.bold('\n🛠️  Qidot CMS CLI\n'));
    console.log('  命令:');
    console.log('    make:model <Name>        生成 Model 类');
    console.log('    make:controller <Name>   生成 Controller');
    console.log('    make:all <Name>          同时生成 Model + Controller');
    console.log('    make:migration <name>    生成迁移文件');
    console.log('    db:migrate               执行数据库迁移');
    console.log('    db:seed                  写入种子数据');
    console.log('    cache:clear              清除缓存');
    console.log('    info                     系统信息');
    console.log('    help                     显示帮助');
    console.log('');
  },
};

// ---- 执行 ----
if (!command || command === 'help') {
  commands.help();
} else if (commands[command]) {
  await commands[command]();
} else {
  console.log(c.red(`未知命令: ${command}`));
  commands.help();
  process.exit(1);
}
