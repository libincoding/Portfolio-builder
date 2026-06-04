import User from '../models/User.js';
import generateToken from '../utils/generateToken.js';
import bcrypt from 'bcryptjs';
import https from 'https';

const sanitizeUser = (userDoc) => {
  const obj = userDoc?.toObject ? userDoc.toObject() : userDoc;
  if (obj && typeof obj === 'object') delete obj.password;
  return obj;
};

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const httpsJson = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            const data = JSON.parse(raw || '{}');
            if (res.statusCode && res.statusCode >= 400) {
              const msg = data?.error_description || data?.error || 'Request failed';
              reject(new Error(msg));
              return;
            }
            resolve(data);
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });

const verifyGoogleIdToken = async (credential) => {
  const token = String(credential || '').trim();
  if (!token) throw new Error('Missing credential');
  const info = await httpsJson(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`
  );

  const expectedAud = process.env.GOOGLE_CLIENT_ID;
  if (expectedAud && info?.aud !== expectedAud) throw new Error('Invalid Google token');
  if (!info?.email) throw new Error('Invalid Google token');
  if (String(info?.email_verified || '') !== 'true') throw new Error('Unverified Google email');

  return {
    email: info.email,
    name: info.name || info.given_name || info.family_name || '',
    picture: info.picture || '',
    sub: info.sub || '',
  };
};

export const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const trimmedName = String(name || '').trim();
    const rawPassword = String(password || '');

    if (!trimmedName) return res.status(400).json({ message: 'Name is required' });
    if (!normalizedEmail) return res.status(400).json({ message: 'Email is required' });
    if (!rawPassword) return res.status(400).json({ message: 'Password is required' });

    const existing = await User.findOne({ email: normalizedEmail }).select('+password');
    if (existing) {
      if (existing.password) return res.status(400).json({ message: 'User exists' });
      const hash = await bcrypt.hash(rawPassword, 10);
      existing.password = hash;
      if (!existing.name) existing.name = trimmedName;
      const providers = new Set([...(existing.authProviders || [])]);
      providers.add('password');
      existing.authProviders = Array.from(providers);
      const saved = await existing.save();
      const token = generateToken(saved._id);
      return res.status(201).json({ user: sanitizeUser(saved), token });
    }

    const hash = await bcrypt.hash(rawPassword, 10);
    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hash,
      authProviders: ['password'],
    });
    const token = generateToken(user._id);
    res.status(201).json({ user: sanitizeUser(user), token });
  } catch (err) { next(err); }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = normalizeEmail(email);
    const rawPassword = String(password || '');
    const user = await User.findOne({ email: normalizedEmail }).select('+password');
    if (!user || !user.password) return res.status(401).json({ message: 'Invalid credentials' });
    const ok = await bcrypt.compare(rawPassword, user.password);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
    const providers = new Set([...(user.authProviders || [])]);
    providers.add('password');
    user.authProviders = Array.from(providers);
    await user.save();
    const token = generateToken(user._id);
    res.json({ user: sanitizeUser(user), token });
  } catch (err) { next(err); }
};

export const googleLogin = async (req, res, next) => {
  try {
    const { credential } = req.body || {};
    const payload = await verifyGoogleIdToken(credential);
    const normalizedEmail = normalizeEmail(payload.email);

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      const providers = new Set([...(existing.authProviders || [])]);
      providers.add('google');
      existing.authProviders = Array.from(providers);
      if (!existing.googleId && payload.sub) existing.googleId = payload.sub;
      if (!existing.picture && payload.picture) existing.picture = payload.picture;
      if (!existing.name && payload.name) existing.name = payload.name;
      const saved = await existing.save();
      const token = generateToken(saved._id);
      return res.json({ user: sanitizeUser(saved), token });
    }

    const name = payload.name || normalizedEmail.split('@')[0] || 'User';
    const user = await User.create({
      name,
      email: normalizedEmail,
      authProviders: ['google'],
      googleId: payload.sub || undefined,
      picture: payload.picture || undefined,
    });
    const token = generateToken(user._id);
    res.json({ user: sanitizeUser(user), token });
  } catch (err) {
    res.status(401);
    next(err);
  }
};
