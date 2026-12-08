const crypto = require('crypto');

const TOKEN_SECRET = process.env.AUTH_SECRET || process.env.ADMIN_PASSWORD || 'embong_pos_secret_key_2026_v2';

function base64UrlEncode(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function base64UrlDecode(str) {
    const padLen = (4 - (str.length % 4)) % 4;
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
    return Buffer.from(padded, 'base64').toString('utf8');
}

function hashPin(pin) {
    const raw = String(pin || '').trim();
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
    return `${salt}:${derived}`;
}

function verifyPin(pin, storedHash) {
    if (!storedHash || !String(storedHash).includes(':')) return false;
    const [salt, keyHex] = String(storedHash).split(':');
    if (!salt || !keyHex) return false;
    const derived = crypto.scryptSync(String(pin || '').trim(), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload, ttlSeconds = 30 * 24 * 3600) {
    const nowSec = Math.floor(Date.now() / 1000);
    const body = {
        ...payload,
        iat: nowSec,
        exp: nowSec + ttlSeconds
    };
    const encodedHeader = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const encodedBody = base64UrlEncode(JSON.stringify(body));
    const signingInput = `${encodedHeader}.${encodedBody}`;
    const sig = crypto
        .createHmac('sha256', TOKEN_SECRET)
        .update(signingInput)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
    return `${signingInput}.${sig}`;
}

function verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [encodedHeader, encodedBody, sig] = parts;
    const signingInput = `${encodedHeader}.${encodedBody}`;
    const expectedSig = crypto
        .createHmac('sha256', TOKEN_SECRET)
        .update(signingInput)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }

    try {
        const payload = JSON.parse(base64UrlDecode(encodedBody));
        const nowSec = Math.floor(Date.now() / 1000);
        if (payload.exp && nowSec > payload.exp) return null;
        return payload;
    } catch (e) {
        return null;
    }
}

module.exports = {
    hashPin,
    verifyPin,
    signToken,
    verifyToken
};
