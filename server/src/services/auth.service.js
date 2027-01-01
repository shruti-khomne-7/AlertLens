import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import User from '../models/user.model.js';
import Session from '../models/session.model.js';

const scrypt = promisify(scryptCallback);
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  return `${salt.toString('base64url')}:${derived.toString('base64url')}`;
}

async function verifyPassword(password, storedHash) {
  const [saltPart, derivedPart] = storedHash.split(':');
  if (!saltPart || !derivedPart) return false;
  const expected = Buffer.from(derivedPart, 'base64url');
  const actual = await scrypt(
    password,
    Buffer.from(saltPart, 'base64url'),
    expected.length,
    { N: 16384, r: 8, p: 1, maxmem: 128 * 1024 * 1024 },
  );
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export async function bootstrapAdmin(email, password) {
  const normalizedEmail = email.toLowerCase();
  const existingAdmin = await User.findOne({ role: 'admin' }).select('_id');
  if (existingAdmin) return existingAdmin;

  const passwordHash = await hashPassword(password);
  try {
    return await User.create({
      email: normalizedEmail,
      displayName: 'AlertLens Admin',
      passwordHash,
      role: 'admin',
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return User.findOne({ email: normalizedEmail });
  }
}

export async function authenticate(email, password) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  const fallbackHash = 'AAAAAAAAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const valid = await verifyPassword(password, user?.passwordHash ?? fallbackHash);
  if (!user || !valid || user.disabledAt) return null;

  const token = randomBytes(32).toString('base64url');
  await Session.create({
    tokenHash: hashToken(token),
    userId: user._id,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return { token, user: publicUser(user) };
}

export async function findSessionUser(token) {
  if (!token || token.length > 200) return null;
  const session = await Session.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: new Date() },
  }).populate('userId');
  if (!session?.userId || session.userId.disabledAt) return null;
  return publicUser(session.userId);
}

export async function revokeSession(token) {
  if (!token || token.length > 200) return;
  await Session.deleteOne({ tokenHash: hashToken(token) });
}

export async function createUser({ email, displayName, password, role }) {
  return User.create({
    email: email.toLowerCase(),
    displayName,
    passwordHash: await hashPassword(password),
    role,
  }).then(publicUser);
}

export async function listUsers() {
  return User.find({ disabledAt: null })
    .select('displayName email role')
    .sort({ displayName: 1 })
    .lean()
    .then((users) => users.map(publicUser));
}

export function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}
