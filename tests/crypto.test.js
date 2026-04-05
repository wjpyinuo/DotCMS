// 安全/加密测试
import { describe, it } from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';

// AES-256-CBC 加密/解密（简化版，与项目中的实现一致）
const ALGORITHM = 'aes-256-cbc';

function encrypt(text, secret) {
  const key = crypto.scryptSync(secret, 'salt', 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

function decrypt(encryptedText, secret) {
  const key = crypto.scryptSync(secret, 'salt', 32);
  const [ivHex, encrypted] = encryptedText.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

describe('AES 加密/解密', () => {
  const secret = 'test-secret-key-2024';

  it('加密后不是明文', () => {
    const text = 'hello world';
    const encrypted = encrypt(text, secret);
    assert.notStrictEqual(encrypted, text);
    assert.ok(encrypted.includes(':')); // iv:encrypted 格式
  });

  it('解密还原原始文本', () => {
    const text = 'Hello, 奇点全站! @#$%';
    const encrypted = encrypt(text, secret);
    const decrypted = decrypt(encrypted, secret);
    assert.strictEqual(decrypted, text);
  });

  it('不同密钥解密失败', () => {
    const text = 'secret data';
    const encrypted = encrypt(text, 'key-A');
    assert.throws(() => decrypt(encrypted, 'key-B'));
  });

  it('每次加密结果不同（随机 IV）', () => {
    const text = 'same text';
    const enc1 = encrypt(text, secret);
    const enc2 = encrypt(text, secret);
    assert.notStrictEqual(enc1, enc2); // IV 不同导致密文不同
  });

  it('空字符串加密解密', () => {
    const encrypted = encrypt('', secret);
    assert.strictEqual(decrypt(encrypted, secret), '');
  });

  it('Unicode 内容正确处理', () => {
    const text = '你好🌍🎉中文测试';
    const encrypted = encrypt(text, secret);
    assert.strictEqual(decrypt(encrypted, secret), text);
  });

  it('长文本加密解密', () => {
    const text = 'A'.repeat(10000);
    const encrypted = encrypt(text, secret);
    assert.strictEqual(decrypt(encrypted, secret), text);
  });
});

describe('JWT 基础验证', () => {
  // 简化版 JWT 签名/验证测试
  const secret = 'jwt-test-secret';

  function sign(payload, secret, expiresIn = '7d') {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString('base64url');
    const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    return `${header}.${body}.${signature}`;
  }

  function verify(token, secret) {
    const [header, body, signature] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    if (signature !== expectedSig) throw new Error('Invalid signature');
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (payload.exp < Date.now()) throw new Error('Token expired');
    return payload;
  }

  it('签名并验证 token', () => {
    const token = sign({ id: 'user-1', username: 'admin' }, secret);
    const decoded = verify(token, secret);
    assert.strictEqual(decoded.id, 'user-1');
    assert.strictEqual(decoded.username, 'admin');
  });

  it('篡改 token 验证失败', () => {
    const token = sign({ id: 'user-1' }, secret);
    const parts = token.split('.');
    const tampered = parts[0] + '.' + parts[1] + '.tampered';
    assert.throws(() => verify(tampered, secret));
  });

  it('不同密钥验证失败', () => {
    const token = sign({ id: 'user-1' }, 'secret-A');
    assert.throws(() => verify(token, 'secret-B'));
  });
});

describe('bcrypt 哈希模拟', () => {
  // 简化版哈希测试
  function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  }

  function verifyPassword(password, stored) {
    const [salt, hash] = stored.split(':');
    const computed = crypto.scryptSync(password, salt, 64).toString('hex');
    return hash === computed;
  }

  it('哈希后不是明文', () => {
    const hash = hashPassword('password123');
    assert.notStrictEqual(hash, 'password123');
  });

  it('正确密码验证通过', () => {
    const hash = hashPassword('myPassword');
    assert.ok(verifyPassword('myPassword', hash));
  });

  it('错误密码验证失败', () => {
    const hash = hashPassword('myPassword');
    assert.ok(!verifyPassword('wrongPassword', hash));
  });

  it('每次哈希结果不同（随机盐）', () => {
    const h1 = hashPassword('same');
    const h2 = hashPassword('same');
    assert.notStrictEqual(h1, h2);
  });
});
