import crypto from 'node:crypto';
import { execute, isDbConfigured, query } from '../config/db.js';

const SKILLS_CACHE_TTL_MS = 60 * 1000;

let tableInitPromise = null;
let cachedAllSkills = null;
let cachedAt = 0;
let inFlightListPromise = null;

function invalidateSkillsCache() {
  cachedAllSkills = null;
  cachedAt = 0;
}

/**
 * Ensures the `ai_skills` table exists in the configured MySQL/TiDB database.
 */
export async function ensureAiSkillsTable() {
  if (!tableInitPromise) {
    tableInitPromise = (async () => {
      await execute(`
        CREATE TABLE IF NOT EXISTS ai_skills (
          id INT AUTO_INCREMENT PRIMARY KEY,
          slug VARCHAR(191) NOT NULL UNIQUE,
          name VARCHAR(160) NOT NULL,
          category VARCHAR(80) NOT NULL DEFAULT 'General',
          summary VARCHAR(400) NOT NULL DEFAULT '',
          install_command VARCHAR(500) NOT NULL DEFAULT '',
          docs MEDIUMTEXT NOT NULL,
          tags VARCHAR(255) NOT NULL DEFAULT '',
          source_url VARCHAR(500) NOT NULL DEFAULT '',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);
    })().catch((err) => {
      tableInitPromise = null;
      throw err;
    });
  }

  return tableInitPromise;
}

function buildSlug(name) {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'skill';
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base}-${suffix}`;
}

/**
 * Validates and normalizes incoming skill payload.
 */
export function validateSkillInput(raw = {}) {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) {
    return { error: 'Skill name is required.' };
  }
  if (name.length > 160) {
    return { error: 'Skill name must be 160 characters or fewer.' };
  }

  const category =
    typeof raw.category === 'string' && raw.category.trim()
      ? raw.category.trim().slice(0, 80)
      : 'General';
  const summary = typeof raw.summary === 'string' ? raw.summary.trim().slice(0, 400) : '';
  const installCommand =
    typeof raw.install_command === 'string' ? raw.install_command.trim().slice(0, 500) : '';
  const docs = typeof raw.docs === 'string' ? raw.docs.trim().slice(0, 50000) : '';
  const tags = typeof raw.tags === 'string' ? raw.tags.trim().slice(0, 255) : '';
  const sourceUrl = typeof raw.source_url === 'string' ? raw.source_url.trim().slice(0, 500) : '';

  if (sourceUrl) {
    try {
      const parsed = new URL(sourceUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { error: 'Source URL must use http:// or https://.' };
      }
    } catch {
      return { error: 'Source URL is not a valid URL.' };
    }
  }

  return {
    value: {
      name,
      category,
      summary,
      install_command: installCommand,
      docs,
      tags,
      source_url: sourceUrl,
    },
  };
}

export async function listSkills({ q = '', category = '' } = {}) {
  const trimmedQ = typeof q === 'string' ? q.trim() : '';
  const trimmedCat = typeof category === 'string' ? category.trim() : '';
  const isUnfiltered = !trimmedQ && (!trimmedCat || trimmedCat.toLowerCase() === 'all');

  if (isUnfiltered) {
    if (cachedAllSkills && Date.now() - cachedAt < SKILLS_CACHE_TTL_MS) {
      return cachedAllSkills;
    }

    if (!inFlightListPromise) {
      inFlightListPromise = (async () => {
        await ensureAiSkillsTable();
        const rows = await query(
          `SELECT id, slug, name, category, summary, install_command, docs, tags, source_url, created_at, updated_at
           FROM ai_skills
           ORDER BY updated_at DESC, id DESC`
        );
        cachedAllSkills = rows;
        cachedAt = Date.now();
        return rows;
      })().finally(() => {
        inFlightListPromise = null;
      });
    }

    try {
      return await inFlightListPromise;
    } catch (err) {
      if (cachedAllSkills) {
        return cachedAllSkills;
      }
      throw err;
    }
  }

  await ensureAiSkillsTable();

  const conditions = [];
  const params = [];

  if (trimmedQ) {
    const pattern = `%${trimmedQ}%`;
    conditions.push('(name LIKE ? OR summary LIKE ? OR tags LIKE ? OR install_command LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  if (trimmedCat && trimmedCat.toLowerCase() !== 'all') {
    conditions.push('category = ?');
    params.push(trimmedCat);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  return query(
    `SELECT id, slug, name, category, summary, install_command, docs, tags, source_url, created_at, updated_at
     FROM ai_skills
     ${whereClause}
     ORDER BY updated_at DESC, id DESC`,
    params
  );
}

/**
 * Warms the DB pool and skills cache in the background without blocking callers.
 */
export function warmSkillsCache() {
  if (!isDbConfigured()) return;
  if (cachedAllSkills && Date.now() - cachedAt < SKILLS_CACHE_TTL_MS) return;
  if (inFlightListPromise) return;

  listSkills().catch((err) => {
    console.warn('[AI Agents] Background DB warm-up skipped:', err.message);
  });
}

export async function getSkillById(id) {
  await ensureAiSkillsTable();
  const rows = await query(
    `SELECT id, slug, name, category, summary, install_command, docs, tags, source_url, created_at, updated_at
     FROM ai_skills
     WHERE id = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

export async function createSkill(input) {
  await ensureAiSkillsTable();
  const slug = buildSlug(input.name);
  const [result] = await execute(
    `INSERT INTO ai_skills (slug, name, category, summary, install_command, docs, tags, source_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
      input.name,
      input.category,
      input.summary,
      input.install_command,
      input.docs,
      input.tags,
      input.source_url,
    ]
  );
  invalidateSkillsCache();
  return getSkillById(result.insertId);
}

export async function updateSkill(id, input) {
  await ensureAiSkillsTable();
  const [result] = await execute(
    `UPDATE ai_skills
     SET name = ?, category = ?, summary = ?, install_command = ?, docs = ?, tags = ?, source_url = ?
     WHERE id = ?`,
    [
      input.name,
      input.category,
      input.summary,
      input.install_command,
      input.docs,
      input.tags,
      input.source_url,
      id,
    ]
  );
  if (!result.affectedRows) {
    return null;
  }
  invalidateSkillsCache();
  return getSkillById(id);
}

export async function deleteSkill(id) {
  await ensureAiSkillsTable();
  const [result] = await execute('DELETE FROM ai_skills WHERE id = ?', [id]);
  if (result.affectedRows > 0) {
    invalidateSkillsCache();
  }
  return result.affectedRows > 0;
}
