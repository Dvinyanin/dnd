import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

const options: ScryptOptions = { N: 16_384, r: 8, p: 5 };
const keyLength = 32;

const getKey = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize(), salt, keyLength, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('base64url');
  return `${salt}.${(await getKey(password, salt)).toString('base64url')}`;
}

export const isPasswordHash = (value: string) =>
  /^[\w-]{22}\.[\w-]{43}$/.test(value);

const missingHash = `missing.${Buffer.alloc(keyLength).toString('base64url')}`;

export async function checkPassword(
  password: string,
  hash = missingHash,
): Promise<boolean> {
  const [salt = '', key = ''] = hash.split('.');
  return timingSafeEqual(
    await getKey(password, salt),
    Buffer.from(key, 'base64url'),
  );
}
