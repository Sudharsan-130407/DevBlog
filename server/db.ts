import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'commonplace.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    bio TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL,
    cover_image TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    reading_time INTEGER NOT NULL DEFAULT 3,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_posts_status_created ON posts(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id);
  CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
`);

export const ALLOWED_CATEGORIES = ['Technology', 'Design', 'Culture', 'Craft', 'Essays'] as const;
export type BlogCategory = (typeof ALLOWED_CATEGORIES)[number];

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':') || storedHash.startsWith('!')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function computeReadingTime(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 72);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'essay'}-${suffix}`;
}

function seedInitialEditorialContent(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (countRow.count > 0) {
    return;
  }

  const now = new Date();
  const daysAgo = (days: number): string => new Date(now.getTime() - days * 86_400_000).toISOString();

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, bio, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const insertPost = db.prepare(
    `INSERT INTO posts (author_id, title, slug, excerpt, content, category, cover_image, status, reading_time, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertComment = db.prepare(
    'INSERT INTO comments (post_id, author_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
  );

  // Non-login editorial archive author profiles
  const claraId = Number(
    insertUser.run(
      'Clara Vance',
      'clara.vance@archive.commonplace.local',
      'Architectural essayist exploring quiet workspaces, spatial design, and long-form craft.',
      '!editorial-archive',
      daysAgo(14)
    ).lastInsertRowid
  );
  const julianId = Number(
    insertUser.run(
      'Julian Mercer',
      'julian.mercer@archive.commonplace.local',
      'Typographer and software engineer writing about reading ergonomics and enduring digital tools.',
      '!editorial-archive',
      daysAgo(12)
    ).lastInsertRowid
  );
  const soraId = Number(
    insertUser.run(
      'Sora Takahashi',
      'sora.takahashi@archive.commonplace.local',
      'Urban researcher documenting civic transit rhythms, public commons, and digital gardens.',
      '!editorial-archive',
      daysAgo(10)
    ).lastInsertRowid
  );

  const postsData = [
    {
      authorId: claraId,
      title: 'The Architecture of Unhurried Rooms',
      slug: 'architecture-of-unhurried-rooms',
      excerpt: 'Why timber, morning light, and deliberate emptiness shape clearer prose than any productivity tool ever invented.',
      category: 'Design',
      coverImage: '/src/assets/images/editorial_architecture_studio_1797239166406.jpg',
      createdAt: daysAgo(5),
      content: `A room teaches you how to think before you open a single notebook. When a desk faces an unbroken wall of glass overlooking evergreens, the eye finds a resting focal length at twenty meters rather than twenty centimeters. That small shift in visual horizon changes the cadence of a sentence.

Most modern software treats attention as a commodity to be mined in ninety-second intervals. Physical studios remind us of a different contract: surfaces should recede so ideas can advance. Raw concrete and pale white oak do not clamor for admiration; they hold daylight calmly as the sun crosses the floor.

## Designing for Quiet Continuity

In the nineteenth century, commonplace books served as personal intellectual workshops—part ledger, part archive, part conversation with absent authors. Returning to that tradition digitally requires subtracting almost everything we have been taught to add to web interfaces.

> "The clarity of a page is measured not by how many tools surround the margin, but by how effortlessly a reader forgets the frame."

When you strip away floating toolbars, pulsing notifications, and decorative chrome, what remains is proportion: a measure of sixty-eight characters per line, generous margins, and typography that honors the pause between paragraphs.

## Returning to the Margin

Real publishing is never a monologue. A thoughtful essay begins a dialogue that unfolds slowly in the margins below—where readers challenge a premise, share a counterexample from their own studio, or preserve a line worth revisiting years later.`,
    },
    {
      authorId: julianId,
      title: 'Metal Type Lessons for Digital Reading',
      slug: 'metal-type-lessons-digital-reading',
      excerpt: 'What nineteenth-century galley proofs and brass calipers still teach software engineers about legibility and hierarchy.',
      category: 'Craft',
      coverImage: '/src/assets/images/editorial_typography_press_1797239165040.jpg',
      createdAt: daysAgo(4),
      content: `Hold a piece of 12-point lead type in your fingers and you immediately understand why early printers respected whitespace. Every gap between lines was a physical strip of metal you had to cut, measure, and lock into a chase. Nothing drifted onto a page by accident.

On screens, spacing is free, which ironically makes restraint harder. Without physical friction, interfaces accumulate boxes inside boxes, borders around every label, and competing weights that exhaust the eye before the third paragraph.

## Three Principles from the Composing Stick

1. Reserve high-contrast ink for primary statements and structural anchors.
2. Let typographic scale and vertical rhythm carry hierarchy before reaching for background fills.
3. Align figures and timestamps in clean tabular columns so lists scan like a well-kept ledger.

## Why Optical Size Matters

Display serifs cut for large headlines carry razor-thin hairlines and sculptural brackets that sing at forty-eight pixels, yet shimmer uncomfortably at twelve. Pairing an expressive editorial serif for titles with a crisp geometric sans for interface controls and metadata keeps both reading modes effortless.`,
    },
    {
      authorId: soraId,
      title: 'Notes from the 6:12 Platform',
      slug: 'notes-from-612-platform',
      excerpt: 'Observing how civic infrastructure creates unscripted calm—and what digital communities can borrow from public transit.',
      category: 'Culture',
      coverImage: '/src/assets/images/editorial_urban_transit_1797239165478.jpg',
      createdAt: daysAgo(2),
      content: `At 6:12 in the morning, a regional train platform operates under an unspoken social contract. No one announces their presence with banners or pop-ups. Signage hangs exactly where the sightline expects it, tactile paving guides footsteps without spectacle, and strangers share the same bench in quiet mutual respect.

Public spaces work when their rules are legible and predictable. The moment an environment becomes noisy or arbitrary, people retreat into defensive postures.

## Community Beyond the Algorithm

Online discussion spaces often fail for the opposite reason: they optimize for velocity over permanence. When every reply is sorted for outrage and buried beneath twenty layers of chrome, thoughtful readers stop writing comments altogether.

A slower comment thread—ordered chronologically, attributed cleanly to real authors, and editable when a writer wants to refine a point—invites people to write remarks they would gladly stand behind a year from now.`,
    },
    {
      authorId: claraId,
      title: 'Botanical Folios and Slow Software',
      slug: 'botanical-folios-slow-software',
      excerpt: 'Building personal knowledge archives that age gracefully over decades rather than breaking with every framework cycle.',
      category: 'Technology',
      coverImage: '/src/assets/images/editorial_botanical_archive_1797239166264.jpg',
      createdAt: daysAgo(1),
      content: `Inside a nineteenth-century herbarium, pressed specimens sit mounted on rag cotton sheets labeled in iron-gall ink. Botanists from three centuries apart can open the same cabinet, read the taxonomy, and add an annotation slip without converting a single file format.

Software rarely earns that kind of longevity, yet the core ingredients are surprisingly humble: plain text structured clearly, a relational database with explicit foreign keys, and clean HTTP boundaries between storage and presentation.

## Stewardship Over Novelty

When you build a publishing platform around straightforward REST endpoints and durable storage, you give authors ownership over their words. Drafts stay private until ready, revisions update cleanly in place, and every conversation stays anchored to the essay that sparked it.

The most resilient tools feel less like amusement parks and more like well-lit reading rooms—always open, fast to load, and respectful of the work you bring to the table.`,
    },
  ];

  const postIds: number[] = [];
  for (const item of postsData) {
    const readingTime = computeReadingTime(item.content);
    const res = insertPost.run(
      item.authorId,
      item.title,
      item.slug,
      item.excerpt,
      item.content,
      item.category,
      item.coverImage,
      'published',
      readingTime,
      item.createdAt,
      item.createdAt
    );
    postIds.push(Number(res.lastInsertRowid));
  }

  insertComment.run(
    postIds[0],
    julianId,
    'The point about focal length resonates deeply. Moving my desk away from the wall cut my end-of-day eye strain in half.',
    daysAgo(4),
    daysAgo(4)
  );
  insertComment.run(
    postIds[0],
    soraId,
    'Especially appreciate the reminder about sixty-eight character measures—wider columns always feel like an endurance test.',
    daysAgo(3),
    daysAgo(3)
  );
  insertComment.run(
    postIds[1],
    claraId,
    'Physical friction in letterpress forced editors to cut weak sentences early. That discipline is worth keeping.',
    daysAgo(3),
    daysAgo(3)
  );
  insertComment.run(
    postIds[2],
    julianId,
    'Chronological comment threads change the tone completely. People actually read the preceding remarks before replying.',
    daysAgo(1),
    daysAgo(1)
  );
}

seedInitialEditorialContent();
