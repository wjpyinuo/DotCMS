/**
 * 安装向导 API
 *
 * 流程：
 * 1. GET  /check   — 检查是否已安装（已安装则拒绝访问）
 * 2. GET  /env     — 环境检测
 * 3. POST /run     — 执行安装（写入配置、建库、创建管理员、锁定）
 */
import express from 'express';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { checkInstallation, markInstalled } from './check.js';
import { initDefaultConfigs, setConfigs } from '../config.js';
import { generateToken } from '../security/crypto.js';
import { logger } from '../../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');

const router = express.Router();

// ---- 安装锁中间件：已安装则拒绝所有写操作 ----
router.use(async (req, res, next) => {
  // GET 请求允许（显示"已安装"页面）
  if (req.method === 'GET') return next();

  // POST 请求：检查是否已安装
  const installed = await checkInstallation();
  if (installed) {
    return res.status(403).json({
      code: 403,
      message: '系统已安装，安装入口已锁定。如需重装请联系管理员。',
    });
  }
  next();
});

// ---- 安装向导页面 ----
router.get('/', async (req, res) => {
  const installed = await checkInstallation();
  if (installed) {
    return res.status(403).send('<h1>403</h1><p>系统已安装，安装入口已锁定。</p>');
  }
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ---- 检查安装状态 ----
router.get('/check', async (req, res) => {
  const installed = await checkInstallation();
  res.json({
    code: 0,
    data: {
      installed,
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
    },
  });
});

// ---- 环境检测 ----
router.get('/env', async (req, res) => {
  const checks = [];

  // Node.js 版本
  const nodeVer = parseInt(process.version.slice(1));
  checks.push({
    name: 'Node.js 版本',
    value: process.version,
    status: nodeVer >= 18 ? 'ok' : 'error',
    message: nodeVer >= 18 ? '满足要求' : '需要 Node.js 18+',
  });

  // 目录权限
  const dirs = ['uploads', 'config', 'logs', 'templates', 'data'];
  for (const dir of dirs) {
    const dirPath = path.join(ROOT, dir);
    try {
      if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
      const testFile = path.join(dirPath, '.write_test');
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);
      checks.push({ name: `目录 ${dir}/`, value: '可写', status: 'ok', message: '权限正常' });
    } catch (err) {
      checks.push({ name: `目录 ${dir}/`, value: '不可写', status: 'error', message: err.message });
    }
  }

  // MySQL 连接检测
  try {
    const dbUrl = process.env.DATABASE_URL || '';
    if (dbUrl.startsWith('mysql://')) {
      checks.push({ name: '数据库', value: 'MySQL', status: 'ok', message: '已配置' });
    } else if (dbUrl.startsWith('file:')) {
      checks.push({ name: '数据库', value: 'SQLite', status: 'warning', message: '建议生产环境使用 MySQL' });
    } else {
      checks.push({ name: '数据库', value: '未配置', status: 'error', message: '请配置 DATABASE_URL' });
    }
  } catch {
    checks.push({ name: '数据库', value: '检测失败', status: 'error', message: '无法读取配置' });
  }

  res.json({ code: 0, data: checks });
});

// ---- 执行安装 ----
router.post('/run', async (req, res) => {
  try {
    // 防止重复安装
    const installed = await checkInstallation();
    if (installed) {
      return res.status(400).json({ code: 400, message: '系统已安装，请勿重复安装。如需重装请删除 config/installed.json 并清空数据库。' });
    }

    const {
      siteName = '我的企业网站',
      siteUrl = '',
      adminUser = 'admin',
      adminEmail = '',
      adminPassword = '',
      domains = [],
    } = req.body;

    // 校验必填
    if (!adminPassword || adminPassword.length < 8) {
      return res.status(400).json({ code: 400, message: '管理员密码至少 8 位' });
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(adminPassword)) {
      return res.status(400).json({ code: 400, message: '密码必须包含大小写字母和数字' });
    }
    if (!adminUser || adminUser.length < 3) {
      return res.status(400).json({ code: 400, message: '管理员用户名至少 3 个字符' });
    }

    // 1. 生成密钥
    const jwtSecret = generateToken(32);
    const encKey = generateToken(32);

    // 2. 写入 .env
    const databaseUrl = process.env.DATABASE_URL || `file:${path.join(ROOT, 'data', 'webbuilder.db')}`;
    const envContent = [
      `DATABASE_URL="${databaseUrl}"`,
      `JWT_SECRET="${jwtSecret}"`,
      `ENCRYPTION_KEY="${encKey}"`,
      `PORT=${process.env.PORT || 3000}`,
      `NODE_ENV=production`,
      `SITE_URL="${siteUrl || `http://localhost:${process.env.PORT || 3000}`}"`,
    ].join('\n');
    fs.writeFileSync(path.join(ROOT, '.env'), envContent);

    // 3. 初始化数据库
    try {
      execSync('npx prisma generate', { cwd: ROOT, stdio: 'pipe' });
      execSync('npx prisma db push --accept-data-loss', {
        cwd: ROOT,
        stdio: 'pipe',
        env: { ...process.env, DATABASE_URL: databaseUrl },
      });
    } catch (err) {
      logger.error('数据库初始化失败:', err.message);
      return res.status(500).json({ code: 500, message: '数据库初始化失败: ' + err.message });
    }

    // 4. 创建管理员和默认数据
    const prisma = new PrismaClient({
      datasources: { db: { url: databaseUrl } },
    });

    // 角色
    const adminRole = await prisma.role.create({
      data: {
        name: '超级管理员',
        description: '系统默认管理员角色，拥有全部权限',
        permissions: JSON.stringify(['*']),
        isSystem: true,
      },
    });

    await prisma.role.create({
      data: {
        name: '普通会员',
        description: '前台注册用户默认角色',
        permissions: JSON.stringify(['article:read', 'product:read', 'comment:create']),
      },
    });

    await prisma.role.create({
      data: {
        name: '编辑',
        description: '可管理文章和评论',
        permissions: JSON.stringify(['article:*', 'page:*', 'category:*', 'tag:*', 'media:*', 'comment:*']),
      },
    });

    // 管理员
    const hashedPassword = await bcrypt.hash(adminPassword, 12);
    const admin = await prisma.user.create({
      data: {
        username: adminUser,
        email: adminEmail || `${adminUser}@example.com`,
        password: hashedPassword,
        nickname: '管理员',
        status: 1,
        roleId: adminRole.id,
      },
    });

    // 默认分类
    await prisma.category.createMany({
      data: [
        { name: '公司新闻', slug: 'news', type: 'article', sortOrder: 1 },
        { name: '行业动态', slug: 'industry', type: 'article', sortOrder: 2 },
        { name: '产品中心', slug: 'products', type: 'product', sortOrder: 3 },
        { name: '帮助中心', slug: 'help', type: 'article', sortOrder: 4 },
      ],
    });

    // 默认页面
    await prisma.page.createMany({
      data: [
        { title: '首页', slug: 'home', content: '{}', isHome: true, status: 1, authorId: admin.id },
        { title: '关于我们', slug: 'about', content: '<h2>关于我们</h2>', status: 1, authorId: admin.id },
        { title: '联系我们', slug: 'contact', content: '<h2>联系我们</h2>', status: 1, authorId: admin.id },
      ],
    });

    // 默认导航
    await prisma.navigation.create({
      data: {
        name: '顶部导航',
        location: 'header',
        items: JSON.stringify([
          { label: '首页', url: '/', target: '_self', children: [] },
          { label: '产品中心', url: '/products', target: '_self', children: [] },
          { label: '新闻动态', url: '/news', target: '_self', children: [] },
          { label: '关于我们', url: '/about', target: '_self', children: [] },
          { label: '联系我们', url: '/contact', target: '_self', children: [] },
        ]),
      },
    });

    await prisma.navigation.create({
      data: {
        name: '底部导航',
        location: 'footer',
        items: JSON.stringify([
          { label: '关于我们', url: '/about', target: '_self', children: [] },
          { label: '联系我们', url: '/contact', target: '_self', children: [] },
        ]),
      },
    });

    // 初始化系统配置
    await initDefaultConfigs();
    await setConfigs({
      'site.name': siteName,
      'site.url': siteUrl,
      'security.jwt_secret': jwtSecret,
      'security.encryption_key': encKey,
    });

    // 域名绑定
    if (domains?.length > 0) {
      for (const domain of domains) {
        await prisma.domainBinding.create({
          data: { domain, isMain: domain === domains[0] },
        });
      }
    }

    await prisma.$disconnect();

    // 5. 写安装标记（锁定）
    await markInstalled({ siteName, adminUser });

    logger.info(`✅ 系统安装成功 - 管理员: ${adminUser}`);

    res.json({
      code: 0,
      message: '安装成功',
      data: { siteName, adminUrl: '/admin', frontendUrl: '/' },
    });
  } catch (err) {
    logger.error('安装失败:', err);
    res.status(500).json({ code: 500, message: '安装失败: ' + err.message });
  }
});

export { router as installerRouter };
