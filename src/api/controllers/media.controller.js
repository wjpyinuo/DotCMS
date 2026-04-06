// 媒体控制器 - 文件上传与管理
import prisma from '../../database/prisma/client.js';
import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { success, paginate } from '../../utils/response.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
const UPLOAD_DIR = path.join(ROOT, 'uploads');

// 确保上传目录存在
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Multer 配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const date = new Date();
    const folder = path.join(UPLOAD_DIR, `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}`);
    if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
    cb(null, folder);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const name = `${uuidv4().replace(/-/g, '')}${ext}`;
    cb(null, name);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'zip', 'rar', 'mp4', 'mp3'];
    // 取所有扩展名，检查每一个（防止 double extension 绕过）
    const name = file.originalname.toLowerCase();
    const allExts = name.split('.').slice(1); // 去掉文件名部分
    if (allExts.length === 0) {
      return cb(new Error('文件缺少扩展名'));
    }
    // 检查是否有不在白名单中的扩展名
    const disallowed = allExts.filter(ext => !allowed.includes(ext));
    if (disallowed.length > 0) {
      return cb(new Error(`不支持的文件格式: .${disallowed.join('.')}`));
    }
    cb(null, true);
  },
});


/**
 * 上传文件
 */
export async function uploadFile(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ code: 400, message: '请选择要上传的文件' });
    }

    const file = req.file;
    let ext = path.extname(file.filename).toLowerCase();
    let relativePath = path.relative(UPLOAD_DIR, file.path);
    let url = `/uploads/${relativePath}`;

    let width = 0, height = 0;

    // SVG 安全处理：转为 PNG 以消除内嵌脚本风险
    if (ext === '.svg') {
      try {
        const newPath = file.path.replace(/\.svg$/i, '.png');
        await sharp(file.path).png().toFile(newPath);
        fs.unlinkSync(file.path);
        // 更新文件信息
        file.filename = file.filename.replace(/\.svg$/i, '.png');
        file.path = newPath;
        file.mimetype = 'image/png';
        // 重新计算路径和 URL
        ext = '.png';
        relativePath = path.relative(UPLOAD_DIR, newPath);
        url = `/uploads/${relativePath}`;
      } catch {
        // sharp 无法处理的 SVG → 删除文件并拒绝
        fs.unlinkSync(file.path);
        return res.status(400).json({ code: 400, message: 'SVG 文件处理失败，请转换为 PNG 后上传' });
      }
    }

    // 图片处理：获取尺寸 + 压缩 + 生成缩略图
    const imageExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
    if (imageExts.includes(ext)) {
      try {
        const metadata = await sharp(file.path).metadata();
        width = metadata.width || 0;
        height = metadata.height || 0;

        // 压缩（超过 2MB 的图片）
        if (file.size > 2 * 1024 * 1024) {
          await sharp(file.path)
            .resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 85 })
            .toFile(file.path + '.compressed');
          fs.renameSync(file.path + '.compressed', file.path);
        }

        // 生成缩略图
        const thumbDir = path.join(path.dirname(file.path), 'thumbs');
        if (!fs.existsSync(thumbDir)) fs.mkdirSync(thumbDir, { recursive: true });
        await sharp(file.path)
          .resize(300, 300, { fit: 'cover' })
          .toFile(path.join(thumbDir, file.filename));
      } catch { /* 非标准图片跳过 */ }
    }

    const media = await prisma.media.create({
      data: {
        filename: file.filename,
        originalName: file.originalname,
        path: relativePath,
        url,
        mimetype: file.mimetype,
        size: file.size,
        width,
        height,
        folder: req.body.folder || '/',
        uploaderId: req.user.id,
      },
    });

    res.status(201).json(success(media, '上传成功'));
  } catch (err) { next(err); }
}

/**
 * 批量上传
 */
export async function uploadMultiple(req, res, next) {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ code: 400, message: '请选择文件' });
    }

    const results = [];
    for (const file of req.files) {
      const ext = path.extname(file.filename).toLowerCase();
      const relativePath = path.relative(UPLOAD_DIR, file.path);
      const url = `/uploads/${relativePath}`;

      const media = await prisma.media.create({
        data: {
          filename: file.filename,
          originalName: file.originalname,
          path: relativePath,
          url,
          mimetype: file.mimetype,
          size: file.size,
          folder: req.body.folder || '/',
          uploaderId: req.user.id,
        },
      });
      results.push(media);
    }

    res.status(201).json(success(results, `上传成功 ${results.length} 个文件`));
  } catch (err) { next(err); }
}

/**
 * 媒体列表
 */
export async function list(req, res, next) {
  try {
    const { page = 1, pageSize = 40, folder, mimetype } = req.query;
    const where = {};
    if (folder) where.folder = folder;
    if (mimetype) where.mimetype = { startsWith: mimetype }; // image/*

    const [list, total] = await Promise.all([
      prisma.media.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (Number(page) - 1) * Number(pageSize),
        take: Number(pageSize),
      }),
      prisma.media.count({ where }),
    ]);

    res.json(paginate(list, total, page, pageSize));
  } catch (err) { next(err); }
}

/**
 * 删除媒体
 */
export async function remove(req, res, next) {
  try {
    const { id } = req.params;
    const media = await prisma.media.findUnique({ where: { id } });
    if (!media) return res.status(404).json({ code: 404, message: '文件不存在' });

    // 删除物理文件
    const filePath = path.join(UPLOAD_DIR, media.path);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    // 删除缩略图
    const thumbPath = path.join(UPLOAD_DIR, path.dirname(media.path), 'thumbs', media.filename);
    if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);

    await prisma.media.delete({ where: { id } });
    res.json(success(null, '删除成功'));
  } catch (err) { next(err); }
}
