import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384; // N=2^14
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELISM = 1;

export function hashPassword(password: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const salt = crypto.randomBytes(16).toString('hex');
        crypto.scrypt(
            password,
            salt,
            SCRYPT_KEYLEN,
            { N: SCRYPT_COST, r: SCRYPT_BLOCK_SIZE, p: SCRYPT_PARALLELISM },
            (err, derivedKey) => {
                if (err) return reject(err);
                resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
            },
        );
    });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
    return new Promise((resolve) => {
        const parts = storedHash.split('$');
        if (parts.length !== 3 || parts[0] !== 'scrypt') return resolve(false);
        const [, salt, hexHash] = parts;
        if (!salt || !hexHash) return resolve(false);
        const expectedBuf = Buffer.from(hexHash, 'hex');
        crypto.scrypt(
            password,
            salt,
            expectedBuf.length,
            { N: SCRYPT_COST, r: SCRYPT_BLOCK_SIZE, p: SCRYPT_PARALLELISM },
            (err, derivedKey) => {
                if (err) return resolve(false);
                if (derivedKey.length !== expectedBuf.length) return resolve(false);
                resolve(crypto.timingSafeEqual(derivedKey, expectedBuf));
            },
        );
    });
}

export function generateSessionToken(): string {
    return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
}
