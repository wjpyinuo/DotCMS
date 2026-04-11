# Secrets Directory

Docker secrets 文件存放于此，**不会提交到 Git**。

## 需要创建的文件

| 文件 | 用途 | 示例 |
|------|------|------|
| `mysql_root_password.txt` | MySQL root 密码 | 32+ 字符随机串 |
| `mysql_password.txt` | MySQL dotcms 用户密码 | 32+ 字符随机串 |
| `redis_password.txt` | Redis 密码 | 32+ 字符随机串 |
| `jwt_secret.txt` | JWT 签名密钥 | 64+ 字符随机串 |

## 快速生成

```bash
openssl rand -hex 32 > secrets/mysql_root_password.txt
openssl rand -hex 32 > secrets/mysql_password.txt
openssl rand -hex 32 > secrets/redis_password.txt
openssl rand -hex 64 > secrets/jwt_secret.txt
```
