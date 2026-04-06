/**
 * 统一日志模块
 * 基于 winston，支持控制台 + 文件输出
 */
import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname: string = path.dirname(fileURLToPath(import.meta.url));
const ROOT: string = path.resolve(__dirname, '../..');
const LOG_DIR: string = path.join(ROOT, 'logs');

const LOG_LEVEL: string = process.env.LOG_LEVEL || 'info';
const IS_PROD: boolean = process.env.NODE_ENV === 'production';

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  IS_PROD
    ? winston.format.json()
    : winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, stack }: winston.Logform.TransformableInfo) => {
          return stack
            ? `${timestamp} ${level}: ${message}\n${stack}`
            : `${timestamp} ${level}: ${message}`;
        }),
      ),
);

const transports: winston.transport[] = [new winston.transports.Console()];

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
      maxsize: 10 * 1024 * 1024,
      maxFiles: 10,
    }),
  );
}

export const logger = winston.createLogger({
  level: LOG_LEVEL,
  format: logFormat,
  transports,
  // 不因未捕获异常退出
  exitOnError: false,
});
