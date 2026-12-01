import jwt, { SignOptions } from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

// Không có giá trị mặc định: thiếu SECRET_KEY thì từ chối ký/xác thực thay vì dùng khóa ai cũng biết.
function getSecretKey(): string {
  const key = process.env.SECRET_KEY;
  if (!key || key.length < 32 || key === 'your-secret-key-for-jwt') {
    throw new Error('SECRET_KEY chưa được cấu hình (cần chuỗi ngẫu nhiên >= 32 ký tự).');
  }
  return key;
}

export function createToken(payload: object, expiresIn: SignOptions['expiresIn'] = '1d'): string {
  return jwt.sign(payload, getSecretKey(), { expiresIn, algorithm: 'HS256' });
}

export function verifyToken(token: string): any {
  const key = getSecretKey();
  try {
    return jwt.verify(token, key, { algorithms: ['HS256'] });
  } catch (err) {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
