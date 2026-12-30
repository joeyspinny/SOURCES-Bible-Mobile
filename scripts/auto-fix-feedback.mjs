#!/usr/bin/env node
/**
 * Zero-dependency Node 22 Autonomous Feedback Fix Runner (Dual-Mode):
 *  - Mode A (GEMINI_API_KEY set): scans real src/ files, generates verified surgical fix
 *    via Gemini, runs `npm run build`, opens a PR (`Closes #<issueNumber>`), and comments on the issue.
 *  - Mode B (GEMINI_API_KEY unset — AGY-quota-first mode): scans real src/ files (ignoring
 *    hallucinated suggestedFiles), verifies `npm run build`, adds `agy-auto-fix-ready` label
 *    to the tracking issue, and posts the real matched repo files for Antigravity Cloud `/automation`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const DEFAULT_MODEL = process.env.GEMINI_AUTO_FIX_MODEL || 'gemini-2.5-flash';
const MAX_PROMPT_FILE_BYTES = 28_000;
const MAX_MATCHED_FILES = 6;

const DOMAIN_FILE_HINTS = [
  {
    pattern: /\b(scroll|offset|verse|chapter|judges|unfurl|roller|parchment|tendril|fade|mask)\b/i,
    files: [
      'src/components/FloatingScrollReader.tsx',
      'src/styles/scrollReader.css',
      'src/components/WordSearchSheet.tsx',
      'src/App.tsx',
    ],
  },
  {
    pattern: /\b(provenance|sinaiticus|vaticanus|leningrad|qumran|bbox|box|corner|resize|handle|purple|witness|second witness)\b/i,
    files: [
      'src/components/ReverseProvenanceSheet.tsx',
      'src/styles/reverseProvenance.css',
      'src/styles/reverseStack.css',
      'src/components/CampaignHub.tsx',
      'src/styles/campaignHub.css',
    ],
  },
  {
    pattern: /\b(feedback|screenshot|capture|html2canvas|annotation|composer|voice)\b/i,
    files: [
      'src/components/FeedbackComposer.tsx',
      'src/styles/feedback.css',
      'src/App.tsx',
      'src/utils/portalRoot.ts',
    ],
  },
  {
    pattern: /\b(codex|folio|whisper|lexicon)\b/i,
    files: [
      'src/components/CodexReaderView.tsx',
      'src/styles/codexReader.css',
      'src/hooks/useCodexFolioData.ts',
    ],
  },
  {
    pattern: /\b(campaign|steward|verify|propose)\b/i,
    files: [
      'src/components/CampaignHub.tsx',
      'src/styles/campaignHub.css',
      'src/utils/campaignApi.ts',
    ],
  },
  {
    pattern: /\b(profile|leaderboard|xp|tier|milestone|notification|login|auth|offline)\b/i,
    files: [
      'src/components/EngagementProfileDrawer.tsx',
      'src/components/NotificationsDrawer.tsx',
      'src/components/OptionalLoginPrompt.tsx',
      'src/utils/authEngagementApi.ts',
      'src/styles/engagementHub.css',
    ],
  },
  {
    pattern: /\b(search|concordance|strongs)\b/i,
    files: [
      'src/components/WordSearchSheet.tsx',
      'src/hooks/useWordSearch.ts',
      'src/styles/wordSearch.css',
    ],
  },
  {
    pattern: /\b(daily|expedition|scroll-seek|root-and-branch|playtest|share)\b/i,
    files: [
      'src/components/DailyPlaytestHub.tsx',
      'src/components/UnifiedDailyRunGame.tsx',
      'src/components/ScrollSeekExpedition.tsx',
      'src/components/RootBranchGame.tsx',
      'src/utils/dailyGamesApi.ts',
    ],
  },
];

export function scanRealRepoFiles(repoRoot = process.cwd()) {
  const srcDir = path.join(repoRoot, 'src');
  const results = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (entry.isFile()) {
        results.push(path.relative(repoRoot, abs).replace(/\\/g, '/'));
      }
    }
  }

  walk(srcDir);
  results.sort();
  return results;
}

export function parseFeedbackInput(env = process.env) {
  let payload = {};
  try {
    payload = JSON.parse(env.PAYLOAD_JSON || '{}') || {};
  } catch {
    payload = {};
  }

  let issueNumber = Number(
    payload.issueNumber || payload.issue_number || env.INPUT_ISSUE_NUMBER || 0,
  );
  const issueUrl = typeof payload.issueUrl === 'string' ? payload.issueUrl : null;
  if ((!issueNumber || !Number.isFinite(issueNumber)) && issueUrl) {
    const match = issueUrl.match(/\/issues\/(\d+)/);
    if (match) issueNumber = Number(match[1]);
  }
  if (!Number.isFinite(issueNumber) || issueNumber <= 0) {
    issueNumber = null;
  }

  let suggestedFiles = [];
  if (Array.isArray(payload.suggestedFiles)) {
    suggestedFiles = payload.suggestedFiles
      .map((s) => String(s || '').trim().replace(/^\.?\//, ''))
      .filter(Boolean);
  } else if (typeof env.INPUT_SUGGESTED_FILES === 'string' && env.INPUT_SUGGESTED_FILES.trim()) {
    suggestedFiles = env.INPUT_SUGGESTED_FILES.split(/[\s,]+/)
      .map((s) => s.trim().replace(/^\.?\//, ''))
      .filter(Boolean);
  }

  return {
    event: env.GITHUB_EVENT_NAME || 'workflow_dispatch',
    feedbackId: String(payload.feedbackId || payload.id || env.INPUT_FEEDBACK_ID || 'manual-test'),
    title: String(payload.title || env.INPUT_TITLE || 'Autonomous feedback fix'),
    summary: String(payload.summary || env.INPUT_SUMMARY || ''),
    text: String(payload.text || env.INPUT_TEXT || ''),
    actionPlan: String(payload.actionPlan || env.INPUT_ACTION_PLAN || ''),
    suggestedFiles,
    riskLevel: String(payload.riskLevel || 'low'),
    confidence: payload.confidence ?? null,
    issueNumber,
    issueUrl,
  };
}

export function resolveRealMatchedFiles(repoRoot, input) {
  const realFiles = scanRealRepoFiles(repoRoot);
  const realSet = new Set(realFiles);

  const validSuggestedFiles = [];
  const ignoredHallucinatedFiles = [];
  for (const raw of input.suggestedFiles || []) {
    const clean = String(raw || '').trim().replace(/^\.?\//, '');
    if (!clean) continue;
    if (realSet.has(clean)) {
      if (!validSuggestedFiles.includes(clean)) validSuggestedFiles.push(clean);
    } else {
      ignoredHallucinatedFiles.push(clean);
    }
  }

  const corpus = [
    input.title,
    input.summary,
    input.text,
    input.actionPlan,
    ...(input.suggestedFiles || []),
  ]
    .filter(Boolean)
    .join('\n');

  const scores = new Map();
  const bump = (file, weight) => {
    if (!realSet.has(file)) return;
    scores.set(file, (scores.get(file) || 0) + weight);
  };

  for (const f of validSuggestedFiles) {
    bump(f, 50);
  }

  for (const hint of DOMAIN_FILE_HINTS) {
    if (hint.pattern.test(corpus)) {
      hint.files.forEach((f, idx) => bump(f, 24 - idx * 3));
    }
  }

  const corpusLower = corpus.toLowerCase();
  const tokens = Array.from(
    new Set(
      corpusLower
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4),
    ),
  );

  for (const file of realFiles) {
    const fileLower = file.toLowerCase();
    const baseName = path.basename(fileLower, path.extname(fileLower));
    if (corpusLower.includes(fileLower) || (baseName.length >= 5 && corpusLower.includes(baseName))) {
      bump(file, 35);
    }
    for (const tok of tokens) {
      if (fileLower.includes(tok)) {
        bump(file, 6);
      }
    }
  }

  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([file]) => file)
    .slice(0, MAX_MATCHED_FILES);

  if (ranked.length === 0 && realSet.has('src/App.tsx')) {
    ranked.push('src/App.tsx');
  }

  return {
    realFileCount: realFiles.length,
    validSuggestedFiles,
    ignoredHallucinatedFiles,
    matchedFiles: ranked,
  };
}

export function applySurgicalEdits(repoRoot, edits, allowedSet) {
  if (!Array.isArray(edits) || edits.length === 0) {
    return { applied: [], rejected: ['No edits supplied'] };
  }
  const applied = [];
  const rejected = [];

  for (const edit of edits) {
    const relPath = String(edit?.path || '').trim().replace(/^\.?\//, '');
    const search = typeof edit?.search === 'string' ? edit.search : '';
    const replace = typeof edit?.replace === 'string' ? edit.replace : '';

    if (!relPath || !allowedSet.has(relPath)) {
      rejected.push(`Rejected non-existent or disallowed file: ${relPath || '(empty)'}`);
      continue;
    }
    if (!search || search === replace) {
      rejected.push(`Rejected empty or no-op search block for ${relPath}`);
      continue;
    }

    const absPath = path.join(repoRoot, relPath);
    const original = fs.readFileSync(absPath, 'utf8');
    const firstIdx = original.indexOf(search);
    if (firstIdx === -1) {
      rejected.push(`Search snippet not found in ${relPath}`);
      continue;
    }
    const secondIdx = original.indexOf(search, firstIdx + search.length);
    if (secondIdx !== -1) {
      rejected.push(`Search snippet matched multiple locations in ${relPath}`);
      continue;
    }

    const updated =
      original.slice(0, firstIdx) + replace + original.slice(firstIdx + search.length);
    fs.writeFileSync(absPath, updated, 'utf8');
    applied.push(relPath);
  }

  return { applied, rejected };
}

async function githubApi(fetchImpl, token, endpoint, method = 'GET', body = null) {
  const res = await fetchImpl(`https://api.github.com${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error(`GitHub API ${method} ${endpoint} failed (${res.status}): ${text.slice(0, 240)}`);
  }
  return json;
}

async function generateGeminiSurgicalPatch({
  fetchImpl,
  apiKey,
  repoRoot,
  input,
  matchedFiles,
  realFiles,
}) {
  const fileSnippets = matchedFiles
    .map((rel) => {
      const abs = path.join(repoRoot, rel);
      const raw = fs.readFileSync(abs, 'utf8');
      const clipped =
        raw.length > MAX_PROMPT_FILE_BYTES
          ? `${raw.slice(0, MAX_PROMPT_FILE_BYTES)}\n/* ... truncated (${raw.length} bytes total) ... */`
          : raw;
      return `=== FILE: ${rel} ===\n${clipped}`;
    })
    .join('\n\n');

  const prompt = [
    `You are an autonomous TypeScript/React fixer for SOURCES-Bible-Mobile.`,
    `Only edit real existing files from the provided list. Return strict JSON.`,
    ``,
    `Feedback Title: ${input.title}`,
    `Summary: ${input.summary}`,
    `User Note / Transcript: ${input.text}`,
    `Action Plan: ${input.actionPlan}`,
    `Tracking Issue: ${input.issueNumber ? `#${input.issueNumber}` : 'none'}`,
    ``,
    `Real src/ files (${realFiles.length} total, showing top matched):`,
    ...matchedFiles.map((f) => `- ${f}`),
    ``,
    `File contents:`,
    fileSnippets,
    ``,
    `Return JSON with shape:`,
    `{`,
    `  "canFix": boolean,`,
    `  "reason": string,`,
    `  "commitMessage": string,`,
    `  "prTitle": string,`,
    `  "prBody": string,`,
    `  "edits": [{ "path": string, "search": string, "replace": string }]`,
    `}`,
    `Rules:`,
    `- Each "search" MUST match an exact unique substring in the real file.`,
    `- Keep edits minimal, surgical, and TypeScript-safe.`,
    `- If context is insufficient for a safe verified fix, set "canFix": false and "edits": [].`,
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(DEFAULT_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.15,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API failed (${res.status}): ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  return JSON.parse(rawText);
}

function runCommand(cmd, args, cwd, execImpl = execFileSync) {
  return execImpl(cmd, args, { cwd, stdio: 'pipe', encoding: 'utf8' });
}

export async function runDualModeFix({
  repoRoot = process.cwd(),
  env = process.env,
  fetchImpl = globalThis.fetch,
  execImpl = execFileSync,
} = {}) {
  const input = parseFeedbackInput(env);
  const realFiles = scanRealRepoFiles(repoRoot);
  const realSet = new Set(realFiles);
  const resolution = resolveRealMatchedFiles(repoRoot, input);

  const repoSlug = env.GITHUB_REPOSITORY || '';
  const ghToken = env.GITHUB_TOKEN || '';
  const geminiKey = (env.GEMINI_API_KEY || '').trim();
  const runUrl =
    env.GITHUB_SERVER_URL && repoSlug && env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${repoSlug}/actions/runs/${env.GITHUB_RUN_ID}`
      : null;

  let mode = geminiKey ? 'gemini-pr' : 'agy-quota-first';
  let prUrl = null;
  let buildPassed = false;
  let appliedFiles = [];
  let fallbackNote = '';

  if (geminiKey) {
    try {
      const plan = await generateGeminiSurgicalPatch({
        fetchImpl,
        apiKey: geminiKey,
        repoRoot,
        input,
        matchedFiles: resolution.matchedFiles,
        realFiles,
      });

      if (plan?.canFix && Array.isArray(plan.edits) && plan.edits.length > 0) {
        const editRes = applySurgicalEdits(repoRoot, plan.edits, realSet);
        appliedFiles = editRes.applied;
        if (appliedFiles.length > 0) {
          try {
            runCommand('npm', ['run', 'build'], repoRoot, execImpl);
            buildPassed = true;
          } catch (buildErr) {
            fallbackNote = `Gemini patch failed build verification: ${String(buildErr?.message || buildErr).slice(0, 220)}`;
            try {
              runCommand('git', ['checkout', '--', '.'], repoRoot, execImpl);
            } catch {
              // ignore revert error
            }
            appliedFiles = [];
          }
        } else {
          fallbackNote = `Gemini edits did not match real files cleanly (${editRes.rejected.join('; ')}).`;
        }

        if (buildPassed && appliedFiles.length > 0 && repoSlug && ghToken) {
          const statusOut = runCommand('git', ['status', '--porcelain'], repoRoot, execImpl).trim();
          if (statusOut) {
            const safeSlug = String(input.issueNumber || input.feedbackId || Date.now())
              .toLowerCase()
              .replace(/[^a-z0-9-_]+/g, '-')
              .slice(0, 40);
            const branchName = `auto-fix/feedback-${safeSlug}`;
            const defaultBranch =
              runCommand('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repoRoot, execImpl).trim() ||
              'main';

            runCommand('git', ['config', 'user.name', 'github-actions[bot]'], repoRoot, execImpl);
            runCommand(
              'git',
              ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'],
              repoRoot,
              execImpl,
            );
            runCommand('git', ['checkout', '-b', branchName], repoRoot, execImpl);
            runCommand('git', ['add', ...appliedFiles], repoRoot, execImpl);
            runCommand(
              'git',
              ['commit', '-m', plan.commitMessage || `fix: ${input.title}`],
              repoRoot,
              execImpl,
            );
            runCommand('git', ['push', 'origin', branchName], repoRoot, execImpl);

            const closesLine = input.issueNumber ? `\n\nCloses #${input.issueNumber}` : '';
            const prBody = [
              plan.prBody || input.summary || input.actionPlan || input.title,
              '',
              '### Verified Files Modified',
              ...appliedFiles.map((f) => `- \`${f}\``),
              '',
              '- Verified with `npm run build`',
              runUrl ? `- Workflow Run: ${runUrl}` : '',
            ]
              .filter(Boolean)
              .join('\n') + closesLine;

            const pr = await githubApi(fetchImpl, ghToken, `/repos/${repoSlug}/pulls`, 'POST', {
              title: plan.prTitle || `fix: ${input.title}`,
              head: branchName,
              base: defaultBranch,
              body: prBody,
            });
            prUrl = pr?.html_url || null;
          }
        }
      } else {
        fallbackNote = plan?.reason || 'Gemini could not propose a confident surgical patch.';
      }
    } catch (err) {
      fallbackNote = `Gemini auto-fix fallback: ${String(err?.message || err).slice(0, 220)}`;
      try {
        runCommand('git', ['checkout', '--', '.'], repoRoot, execImpl);
      } catch {
        // ignore revert error
      }
    }
  }

  // AGY-quota-first path (when GEMINI_API_KEY is unset or Gemini did not open a PR)
  if (!prUrl) {
    mode = 'agy-quota-first';
    try {
      runCommand('npm', ['run', 'build'], repoRoot, execImpl);
      buildPassed = true;
    } catch {
      buildPassed = false;
    }

    if (input.issueNumber && repoSlug && ghToken) {
      try {
        await githubApi(
          fetchImpl,
          ghToken,
          `/repos/${repoSlug}/issues/${input.issueNumber}/labels`,
          'POST',
          { labels: ['agy-auto-fix-ready'] },
        );
      } catch (err) {
        console.warn('[auto-fix-feedback] label warning:', err?.message || err);
      }
    }
  }

  if (input.issueNumber && repoSlug && ghToken) {
    const bodyLines = prUrl
      ? [
          `### Autonomous Feedback Fix — Pull Request Opened`,
          `**PR:** ${prUrl}`,
          `**Title:** ${input.title}`,
          `**Build Verification:** Passed (\`npm run build\`)`,
          runUrl ? `**Workflow Run:** ${runUrl}` : '',
          ``,
          `**Modified Real \`src/\` Files:**`,
          ...appliedFiles.map((f) => `- \`${f}\``),
        ]
      : [
          `### Autonomous Feedback Receiver — AGY Cloud Auto-Fix Ready`,
          `**Mode:** AGY-quota-first (\`agy-auto-fix-ready\` label applied)`,
          `**Title:** ${input.title}`,
          `**Decision:** ${input.riskLevel} risk (confidence: ${input.confidence ?? 'n/a'})`,
          `**Baseline Build:** ${buildPassed ? 'Passed (`npm run build`)' : 'Failed'}`,
          runUrl ? `**Workflow Run:** ${runUrl}` : '',
          fallbackNote ? `**Note:** ${fallbackNote}` : '',
          ``,
          `**Real Matched \`src/\` Files (scanned from repository):**`,
          ...resolution.matchedFiles.map((f) => `- \`${f}\``),
          ...(resolution.ignoredHallucinatedFiles.length > 0
            ? [
                ``,
                `**Ignored Non-Existent Suggested Paths:**`,
                ...resolution.ignoredHallucinatedFiles.map((f) => `- ~~\`${f}\`~~`),
              ]
            : []),
          ``,
          `**Action Plan:**`,
          input.actionPlan || input.summary || '(none provided)',
        ];

    await githubApi(
      fetchImpl,
      ghToken,
      `/repos/${repoSlug}/issues/${input.issueNumber}/comments`,
      'POST',
      { body: bodyLines.filter((l) => l !== '').join('\n') },
    );
  }

  return {
    mode,
    issueNumber: input.issueNumber,
    prUrl,
    buildPassed,
    appliedFiles,
    ...resolution,
    fallbackNote,
  };
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  runDualModeFix()
    .then((summary) => {
      console.log('=== Auto Fix Feedback Summary ===');
      console.log(JSON.stringify(summary, null, 2));
      if (!summary.buildPassed && !summary.prUrl) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error('[auto-fix-feedback] fatal:', err);
      process.exitCode = 1;
    });
}
