import { authenticate, createUser, listUsers, revokeSession } from '../services/auth.service.js';
import { readSessionToken } from '../middleware/authentication.js';

const cookieOptions = () => [
  'Path=/',
  'HttpOnly',
  'SameSite=Strict',
  `Max-Age=${12 * 60 * 60}`,
  ...(process.env.NODE_ENV === 'production' ? ['Secure'] : []),
].join('; ');

export async function login(request, response) {
  const result = await authenticate(request.validated.body.email, request.validated.body.password);
  if (!result) {
    response.status(401).json({ error: { message: 'Invalid email or password' } });
    return;
  }

  response.setHeader('Set-Cookie', `alertlens_session=${result.token}; ${cookieOptions()}`);
  response.json({ user: result.user });
}

export async function logout(request, response) {
  await revokeSession(readSessionToken(request));
  response.setHeader('Set-Cookie', 'alertlens_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
  response.status(204).end();
}

export function currentUser(request, response) {
  response.json({ user: request.user });
}

export async function addUser(request, response) {
  const user = await createUser(request.validated.body);
  response.status(201).json({ user });
}

export async function getUsers(_request, response) {
  response.json({ users: await listUsers() });
}

export function userInfo(user) {
  return publicUser(user);
}
