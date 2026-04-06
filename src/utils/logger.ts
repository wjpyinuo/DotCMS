/**
 * Qidot CMS — 统一日志模块
 * 
 * 特性：
 * - 控制台 + 文件双输出
 * - 生产环境自动按日期分片
 * - JSON 结构化输出（便于日志聚合）
 * - 日志级别过滤
 */

import winston from 'winston';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const LOG_DIR = path.join(ROOT, 'logs');

const IS_PROD = process.env.NODE_ENV === 'production';

const logFormat = IS_PROD
  ? winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
      winston.format.json(),
    )
  : winston.format.combine(
      winston.format.timestamp({ format: 'HH:mm:ss.SSS' }),
      winston.format.colorize(),
      winston.format.printf(({ timestamp, level, message, ...meta }) => {
        const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
        return `${timestamp} ${level}: ${message}${metaStr}`;
      }),
    );

const transports: winston.transport[] = [
  new winston.transports.Console({
    level: IS_PROD ? 'info' : 'debug',
  }),
];

// 生产环境写入文件
if (IS_PROD) {
  transports.push(
    new winston.transports.File({
      filename: path.join(LOG_DIR, 'error.log'),
      level: 'error',
      maxsize: 10 * 1024 * 1024, // 10MB
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(LOG_DIR, 'combined.log'),
      maxsize: 20 * 1024 * 1024, // 20MB
      maxFiles: 10,
    }),
  );
}

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'debug',
  format: logFormat,
  transports,
  defaultMeta: { service: 'qidot-cms' },
  silent: process.env.NODE_ENV === 'test',
});

/**
 * 创建带模块标识的子 logger
 */
export function createModuleLogger(moduleName: string): winston.Logger {
  return logger.child({ module: moduleName });
}
