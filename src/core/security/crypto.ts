// AES-256-CBC 加密模块
import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

// 从环境变量或配置获取密钥
function getSecretKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) {
    throw new Error('环境变量 ENCRYPTION_KEY 未设置');
  }
  return crypto.createHash('sha256').update(key).digest();
}

/**
 * AES-256 加密
 */
export function aesEncrypt(text: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const key = getSecretKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

/**
 * AES-256 解密
 */
export function aesDecrypt(encryptedText: string): string | null {
  try {
    const [ivHex, encrypted] = encryptedText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const key = getSecretKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch {
    return null;
  }
}

/**
 * 哈希（单向）
 */
export function hashData(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * 生成随机令牌
 */
export function generateToken(length: number = 48): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * 生成许可证密钥
 */
export function generateLicense(domain: string, secret: string): string {
  const payload = JSON.stringify({ domain, created: Date.now() });
  const hmac = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const data = Buffer.from(payload).toString('base64');
  return `${data}.${hmac}`;
}

/**
 * 验证许可证
 */
export function verifyLicense(license: string, domain: string, secret: string): boolean {
  try {
    const [dataBase64, hmac] = license.split('.');
    const payload = Buffer.from(dataBase64, 'base64').toString();
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    if (hmac !== expected) return false;

    const { domain: boundDomain } = JSON.parse(payload) as { domain: string };
    return boundDomain === domain;
  } catch {
    return false;
  }
}

/**
 * 加密数据库中的敏感字段
 */
export function encryptField(value: string | null | undefined): string | null | undefined {
  if (!value) return value;
  return aesEncrypt(String(value));
}

export function decryptField(encrypted: string | null | undefined): string | null | undefined {
  if (!encrypted) return encrypted;
  return aesDecrypt(encrypted);
}
