import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_CATEGORIES,
  computeReadingTime,
  db,
  hashPassword,
  hashToken,
  makeSlug,
  verifyPassword,
} from './server/db.ts';

dotenv.config();

interface AuthUser {
  id: number;
  name: string;
  email: string;
  bio: string;
  createdAt: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionTokenHash?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAFE_LOCAL_COVER_REGEX = /^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower === '169.254.169.254'
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) return true;
  return false;
}

function validateCoverImageUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Cover image URL must be a string.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  if (trimmed.length > 500) {
    return { ok: false, error: 'Cover image URL cannot exceed 500 characters.' };
  }
  if (SAFE_LOCAL_COVER_REGEX.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'External cover images must use HTTPS.' };
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return { ok: false, error: 'Invalid cover image host.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Please enter a valid HTTPS image URL or select an editorial cover.' };
  }
}

function parsePositiveInt(val: string | undefined): number | null {
  if (!val || !/^\d+$/.test(val)) return null;
  const num = Number(val);
  if (!Number.isSafeInteger(num) || num <= 0) return null;
  return num;
}

function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

function createUserSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, now.toISOString());
  return token;
}

function resolveBearerUser(req: AuthedRequest): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return;
  const token = header.slice(7).trim();
  if (!token || token.length > 256) return;

  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.bio, u.created_at AS createdAt, s.expires_at AS expiresAt
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (AuthUser & { expiresAt: string }) | undefined;

  if (!row) return;
  if (new Date(row.expiresAt).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return;
  }

  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    bio: row.bio,
    createdAt: row.createdAt,
  };
  req.sessionTokenHash = tokenHash;
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  resolveBearerUser(req);
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  resolveBearerUser(req);
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

function mapPostRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    authorId: Number(row.authorId),
    authorName: String(row.authorName),
    authorBio: String(row.authorBio ?? ''),
    title: String(row.title),
    slug: String(row.slug),
    excerpt: String(row.excerpt),
    content: String(row.content),
    category: String(row.category),
    coverImage: String(row.coverImage ?? ''),
    status: String(row.status),
    readingTime: Number(row.readingTime),
    commentCount: Number(row.commentCount ?? 0),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

function mapCommentRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    postId: Number(row.postId),
    authorId: Number(row.authorId),
    authorName: String(row.authorName),
    content: String(row.content),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Auth Routes ---
  app.post('/api/auth/register', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const bio = typeof body?.bio === 'string' ? body.bio.trim() : '';

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
      return;
    }
    if (!EMAIL_REGEX.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (bio.length > 240) {
      res.status(400).json({ error: 'Bio cannot exceed 240 characters.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const result = db
      .prepare('INSERT INTO users (name, email, bio, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, bio, passwordHash, now);

    const userId = Number(result.lastInsertRowid);
    const token = createUserSession(userId);
    res.status(201).json({
      token,
      user: { id: userId, name, email, bio, createdAt: now },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!EMAIL_REGEX.test(email) || !password || password.length > 128) {
      res.status(400).json({ error: 'Please enter both a valid email and password.' });
      return;
    }

    const userRow = db
      .prepare(
        'SELECT id, name, email, bio, password_hash AS passwordHash, created_at AS createdAt FROM users WHERE email = ?'
      )
      .get(email) as
      | (AuthUser & { passwordHash: string })
      | undefined;

    if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createUserSession(userRow.id);
    res.json({
      token,
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        bio: userRow.bio,
        createdAt: userRow.createdAt,
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const bio = typeof body?.bio === 'string' ? body.bio.trim() : '';

    if (name.length < 2 || name.length > 60) {
      res.status(400).json({ error: 'Display name must be between 2 and 60 characters.' });
      return;
    }
    if (bio.length > 240) {
      res.status(400).json({ error: 'Bio cannot exceed 240 characters.' });
      return;
    }

    db.prepare('UPDATE users SET name = ?, bio = ? WHERE id = ?').run(name, bio, req.user!.id);
    res.json({
      user: {
        ...req.user!,
        name,
        bio,
      },
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.sessionTokenHash) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
    }
    res.json({ ok: true });
  });

  // --- Posts RESTful API ---
  app.get('/api/posts', optionalAuth, (req: AuthedRequest, res) => {
    const rawCategory = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const rawSearch = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const mine = req.query.mine === '1';

    if (mine && !req.user) {
      res.status(401).json({ error: 'Sign in to view your essays and drafts.' });
      return;
    }

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (mine && req.user) {
      conditions.push('p.author_id = ?');
      params.push(req.user.id);
    } else {
      conditions.push("p.status = 'published'");
    }

    if (rawCategory && rawCategory !== 'All') {
      if (!(ALLOWED_CATEGORIES as readonly string[]).includes(rawCategory)) {
        res.status(400).json({ error: 'Invalid category filter.' });
        return;
      }
      conditions.push('p.category = ?');
      params.push(rawCategory);
    }

    if (rawSearch) {
      const escaped = `%${escapeLikePattern(rawSearch)}%`;
      conditions.push("(p.title LIKE ? ESCAPE '\\' OR p.excerpt LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\')");
      params.push(escaped, escaped, escaped);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limitParam = Math.min(50, Math.max(1, Number(req.query.limit) || 30));
    const offsetParam = Math.max(0, Number(req.query.offset) || 0);

    const rows = db
      .prepare(
        `SELECT p.id, p.author_id AS authorId, u.name AS authorName, u.bio AS authorBio,
                p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image AS coverImage,
                p.status, p.reading_time AS readingTime, p.created_at AS createdAt, p.updated_at AS updatedAt,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS commentCount
         FROM posts p
         JOIN users u ON u.id = p.author_id
         ${whereClause}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitParam, offsetParam) as Record<string, unknown>[];

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM posts p
         JOIN users u ON u.id = p.author_id
         ${whereClause}`
      )
      .get(...params) as { total: number };

    res.json({
      posts: rows.map(mapPostRow),
      total: Number(countRow.total),
      categories: ['All', ...ALLOWED_CATEGORIES],
    });
  });

  app.get('/api/posts/:id', optionalAuth, (req: AuthedRequest, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      res.status(400).json({ error: 'Invalid essay identifier.' });
      return;
    }

    const postRow = db
      .prepare(
        `SELECT p.id, p.author_id AS authorId, u.name AS authorName, u.bio AS authorBio,
                p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image AS coverImage,
                p.status, p.reading_time AS readingTime, p.created_at AS createdAt, p.updated_at AS updatedAt,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS commentCount
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.id = ?`
      )
      .get(postId) as Record<string, unknown> | undefined;

    if (!postRow) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }

    if (postRow.status !== 'published' && Number(postRow.authorId) !== req.user?.id) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }

    const commentRows = db
      .prepare(
        `SELECT c.id, c.post_id AS postId, c.author_id AS authorId, u.name AS authorName,
                c.content, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM comments c
         JOIN users u ON u.id = c.author_id
         WHERE c.post_id = ?
         ORDER BY c.created_at ASC, c.id ASC`
      )
      .all(postId) as Record<string, unknown>[];

    res.json({
      post: mapPostRow(postRow),
      comments: commentRows.map(mapCommentRow),
    });
  });

  app.post('/api/posts', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body as Record<string, unknown>;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const excerpt = typeof body?.excerpt === 'string' ? body.excerpt.trim() : '';
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    const category = typeof body?.category === 'string' ? body.category.trim() : '';
    const status = body?.status === 'draft' ? 'draft' : 'published';

    if (title.length < 3 || title.length > 140) {
      res.status(400).json({ error: 'Title must be between 3 and 140 characters.' });
      return;
    }
    if (excerpt.length < 10 || excerpt.length > 300) {
      res.status(400).json({ error: 'Summary excerpt must be between 10 and 300 characters.' });
      return;
    }
    if (content.length < 20 || content.length > 50000) {
      res.status(400).json({ error: 'Essay content must be between 20 and 50,000 characters.' });
      return;
    }
    if (!(ALLOWED_CATEGORIES as readonly string[]).includes(category)) {
      res.status(400).json({ error: 'Please select a valid category.' });
      return;
    }

    const coverResult = validateCoverImageUrl(body?.coverImage);
    if (!coverResult.ok) {
      res.status(400).json({ error: coverResult.error });
      return;
    }

    const now = new Date().toISOString();
    const slug = makeSlug(title);
    const readingTime = computeReadingTime(content);

    const insertRes = db
      .prepare(
        `INSERT INTO posts (author_id, title, slug, excerpt, content, category, cover_image, status, reading_time, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        title,
        slug,
        excerpt,
        content,
        category,
        coverResult.value,
        status,
        readingTime,
        now,
        now
      );

    const createdId = Number(insertRes.lastInsertRowid);
    const createdRow = db
      .prepare(
        `SELECT p.id, p.author_id AS authorId, u.name AS authorName, u.bio AS authorBio,
                p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image AS coverImage,
                p.status, p.reading_time AS readingTime, p.created_at AS createdAt, p.updated_at AS updatedAt,
                0 AS commentCount
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.id = ?`
      )
      .get(createdId) as Record<string, unknown>;

    res.status(201).json({ post: mapPostRow(createdRow) });
  });

  app.put('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      res.status(400).json({ error: 'Invalid essay identifier.' });
      return;
    }

    const existing = db.prepare('SELECT id, author_id AS authorId FROM posts WHERE id = ?').get(postId) as
      | { id: number; authorId: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }
    if (existing.authorId !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit essays you authored.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const excerpt = typeof body?.excerpt === 'string' ? body.excerpt.trim() : '';
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    const category = typeof body?.category === 'string' ? body.category.trim() : '';
    const status = body?.status === 'draft' ? 'draft' : 'published';

    if (title.length < 3 || title.length > 140) {
      res.status(400).json({ error: 'Title must be between 3 and 140 characters.' });
      return;
    }
    if (excerpt.length < 10 || excerpt.length > 300) {
      res.status(400).json({ error: 'Summary excerpt must be between 10 and 300 characters.' });
      return;
    }
    if (content.length < 20 || content.length > 50000) {
      res.status(400).json({ error: 'Essay content must be between 20 and 50,000 characters.' });
      return;
    }
    if (!(ALLOWED_CATEGORIES as readonly string[]).includes(category)) {
      res.status(400).json({ error: 'Please select a valid category.' });
      return;
    }

    const coverResult = validateCoverImageUrl(body?.coverImage);
    if (!coverResult.ok) {
      res.status(400).json({ error: coverResult.error });
      return;
    }

    const now = new Date().toISOString();
    const readingTime = computeReadingTime(content);

    db.prepare(
      `UPDATE posts
       SET title = ?, excerpt = ?, content = ?, category = ?, cover_image = ?, status = ?, reading_time = ?, updated_at = ?
       WHERE id = ? AND author_id = ?`
    ).run(title, excerpt, content, category, coverResult.value, status, readingTime, now, postId, req.user!.id);

    const updatedRow = db
      .prepare(
        `SELECT p.id, p.author_id AS authorId, u.name AS authorName, u.bio AS authorBio,
                p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image AS coverImage,
                p.status, p.reading_time AS readingTime, p.created_at AS createdAt, p.updated_at AS updatedAt,
                (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS commentCount
         FROM posts p
         JOIN users u ON u.id = p.author_id
         WHERE p.id = ?`
      )
      .get(postId) as Record<string, unknown>;

    res.json({ post: mapPostRow(updatedRow) });
  });

  app.delete('/api/posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      res.status(400).json({ error: 'Invalid essay identifier.' });
      return;
    }

    const existing = db.prepare('SELECT id, author_id AS authorId FROM posts WHERE id = ?').get(postId) as
      | { id: number; authorId: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }
    if (existing.authorId !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete essays you authored.' });
      return;
    }

    db.prepare('DELETE FROM posts WHERE id = ? AND author_id = ?').run(postId, req.user!.id);
    res.json({ deletedId: postId });
  });

  // --- Comments RESTful API ---
  app.get('/api/posts/:id/comments', optionalAuth, (req: AuthedRequest, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      res.status(400).json({ error: 'Invalid essay identifier.' });
      return;
    }

    const post = db.prepare('SELECT id, status, author_id AS authorId FROM posts WHERE id = ?').get(postId) as
      | { id: number; status: string; authorId: number }
      | undefined;

    if (!post || (post.status !== 'published' && post.authorId !== req.user?.id)) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }

    const commentRows = db
      .prepare(
        `SELECT c.id, c.post_id AS postId, c.author_id AS authorId, u.name AS authorName,
                c.content, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM comments c
         JOIN users u ON u.id = c.author_id
         WHERE c.post_id = ?
         ORDER BY c.created_at ASC, c.id ASC`
      )
      .all(postId) as Record<string, unknown>[];

    res.json({ comments: commentRows.map(mapCommentRow) });
  });

  app.post('/api/posts/:id/comments', requireAuth, (req: AuthedRequest, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      res.status(400).json({ error: 'Invalid essay identifier.' });
      return;
    }

    const post = db.prepare('SELECT id, status, author_id AS authorId FROM posts WHERE id = ?').get(postId) as
      | { id: number; status: string; authorId: number }
      | undefined;

    if (!post || (post.status !== 'published' && post.authorId !== req.user!.id)) {
      res.status(404).json({ error: 'Essay not found.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (content.length < 1 || content.length > 2000) {
      res.status(400).json({ error: 'Comment must be between 1 and 2,000 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const insertRes = db
      .prepare('INSERT INTO comments (post_id, author_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(postId, req.user!.id, content, now, now);

    const createdId = Number(insertRes.lastInsertRowid);
    const createdRow = db
      .prepare(
        `SELECT c.id, c.post_id AS postId, c.author_id AS authorId, u.name AS authorName,
                c.content, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM comments c
         JOIN users u ON u.id = c.author_id
         WHERE c.id = ?`
      )
      .get(createdId) as Record<string, unknown>;

    res.status(201).json({ comment: mapCommentRow(createdRow) });
  });

  app.put('/api/comments/:id', requireAuth, (req: AuthedRequest, res) => {
    const commentId = parsePositiveInt(req.params.id);
    if (!commentId) {
      res.status(400).json({ error: 'Invalid comment identifier.' });
      return;
    }

    const existing = db.prepare('SELECT id, author_id AS authorId FROM comments WHERE id = ?').get(commentId) as
      | { id: number; authorId: number }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (existing.authorId !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit your own comments.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const content = typeof body?.content === 'string' ? body.content.trim() : '';
    if (content.length < 1 || content.length > 2000) {
      res.status(400).json({ error: 'Comment must be between 1 and 2,000 characters.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE comments SET content = ?, updated_at = ? WHERE id = ? AND author_id = ?').run(
      content,
      now,
      commentId,
      req.user!.id
    );

    const updatedRow = db
      .prepare(
        `SELECT c.id, c.post_id AS postId, c.author_id AS authorId, u.name AS authorName,
                c.content, c.created_at AS createdAt, c.updated_at AS updatedAt
         FROM comments c
         JOIN users u ON u.id = c.author_id
         WHERE c.id = ?`
      )
      .get(commentId) as Record<string, unknown>;

    res.json({ comment: mapCommentRow(updatedRow) });
  });

  app.delete('/api/comments/:id', requireAuth, (req: AuthedRequest, res) => {
    const commentId = parsePositiveInt(req.params.id);
    if (!commentId) {
      res.status(400).json({ error: 'Invalid comment identifier.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT c.id, c.author_id AS authorId, p.author_id AS postAuthorId
         FROM comments c
         JOIN posts p ON p.id = c.post_id
         WHERE c.id = ?`
      )
      .get(commentId) as { id: number; authorId: number; postAuthorId: number } | undefined;

    if (!row) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (row.authorId !== req.user!.id && row.postAuthorId !== req.user!.id) {
      res.status(403).json({ error: 'Only the comment author or essay author can delete this comment.' });
      return;
    }

    db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
    res.json({ deletedId: commentId });
  });

  // --- Vite Dev Middleware / Production Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`The Commonplace server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
