import { Router } from 'express';
import { getAdminSession, requireAdminApiAuth } from '../middleware/adminAuth.js';
import {
  GitHubImportError,
  importSkillFromGitHub,
} from '../services/githubSkillImportService.js';
import {
  createSkill,
  deleteSkill,
  listSkills,
  updateSkill,
  validateSkillInput,
} from '../services/aiSkillsService.js';

const router = Router();

function parsePositiveId(rawId) {
  const num = Number(rawId);
  return Number.isInteger(num) && num > 0 ? num : null;
}

router.get('/ai-agents', async (req, res) => {
  let skills = [];
  let dbError = null;

  try {
    skills = await listSkills();
  } catch (err) {
    console.error('[AI Agents] Failed to load skills:', err.message);
    dbError = 'Could not load skills from database right now.';
  }

  const categories = [...new Set(skills.map((item) => item.category).filter(Boolean))];
  const isAdmin = Boolean(getAdminSession(req));
  const skillsJson = JSON.stringify(skills).replace(/</g, '\\u003c');

  res.render('pages/ai-agents.njk', {
    title: 'AI Agents - My DevTools',
    skills,
    skillsJson,
    categories,
    dbError,
    isAdmin,
  });
});

router.get('/api/ai-agents/skills', async (req, res) => {
  try {
    const skills = await listSkills({
      q: req.query.q,
      category: req.query.category,
    });
    return res.json({ skills });
  } catch (err) {
    console.error('[AI Agents] GET /skills failed:', err.message);
    return res.status(500).json({ error: 'Failed to load skills.' });
  }
});

router.post('/api/ai-agents/skills/import-github', requireAdminApiAuth, async (req, res) => {
  try {
    const imported = await importSkillFromGitHub(req.body?.url);
    const { value, error } = validateSkillInput(imported.skill);
    if (error) {
      return res.status(400).json({ error });
    }
    return res.json({
      skill: value,
      mode: imported.mode,
      note: imported.note,
    });
  } catch (err) {
    if (err instanceof GitHubImportError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('[AI Agents] POST /skills/import-github failed:', err.message);
    return res.status(502).json({ error: 'Không thể đọc dữ liệu từ GitHub lúc này.' });
  }
});

router.post('/api/ai-agents/skills', requireAdminApiAuth, async (req, res) => {
  const { value, error } = validateSkillInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const skill = await createSkill(value);
    return res.status(201).json({ skill });
  } catch (err) {
    console.error('[AI Agents] POST /skills failed:', err.message);
    return res.status(500).json({ error: 'Failed to create skill.' });
  }
});

router.put('/api/ai-agents/skills/:id', requireAdminApiAuth, async (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid skill ID.' });
  }

  const { value, error } = validateSkillInput(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const skill = await updateSkill(id, value);
    if (!skill) {
      return res.status(404).json({ error: 'Skill not found.' });
    }
    return res.json({ skill });
  } catch (err) {
    console.error('[AI Agents] PUT /skills/:id failed:', err.message);
    return res.status(500).json({ error: 'Failed to update skill.' });
  }
});

router.delete('/api/ai-agents/skills/:id', requireAdminApiAuth, async (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid skill ID.' });
  }

  try {
    const deleted = await deleteSkill(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Skill not found.' });
    }
    return res.json({ deleted: true });
  } catch (err) {
    console.error('[AI Agents] DELETE /skills/:id failed:', err.message);
    return res.status(500).json({ error: 'Failed to delete skill.' });
  }
});

export default router;
