import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applySurgicalEdits,
  parseFeedbackInput,
  resolveRealMatchedFiles,
  runDualModeFix,
  scanRealRepoFiles,
} from '../scripts/auto-fix-feedback.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

test('scanRealRepoFiles and resolveRealMatchedFiles ignore hallucinated files and match real src/ files', () => {
  const realFiles = scanRealRepoFiles(REPO_ROOT);
  assert.ok(realFiles.includes('src/components/FloatingScrollReader.tsx'));
  assert.ok(realFiles.includes('src/components/ReverseProvenanceSheet.tsx'));
  assert.ok(realFiles.includes('src/components/FeedbackComposer.tsx'));

  const res = resolveRealMatchedFiles(REPO_ROOT, {
    title: 'Codex Sinaiticus purple box corners cannot be dragged in Verse Provenance',
    summary: 'Dragging resize handles on Luke 3:37 fails on touch.',
    text: 'Please fix the purple box corner handles in provenance.',
    actionPlan: 'Inspect ReverseProvenanceSheet and add stopPropagation on corner resize.',
    suggestedFiles: [
      'src/components/VerseProvenanceSheet.tsx',
      'src/components/NonExistentHallucination.tsx',
      'src/components/ReverseProvenanceSheet.tsx',
    ],
  });

  assert.deepEqual(res.validSuggestedFiles, ['src/components/ReverseProvenanceSheet.tsx']);
  assert.deepEqual(res.ignoredHallucinatedFiles, [
    'src/components/VerseProvenanceSheet.tsx',
    'src/components/NonExistentHallucination.tsx',
  ]);
  assert.ok(res.matchedFiles.includes('src/components/ReverseProvenanceSheet.tsx'));
  assert.ok(!res.matchedFiles.includes('src/components/VerseProvenanceSheet.tsx'));
});

test('parseFeedbackInput extracts issueNumber from payload or issueUrl', () => {
  const parsed = parseFeedbackInput({
    GITHUB_EVENT_NAME: 'repository_dispatch',
    PAYLOAD_JSON: JSON.stringify({
      feedbackId: 'fb_31',
      title: 'Feedback screenshot captures scroll view behind provenance',
      issueUrl: 'https://github.com/joeyspinny/SOURCES-Bible-Mobile/issues/31',
      suggestedFiles: ['./src/components/FeedbackComposer.tsx'],
    }),
  });
  assert.equal(parsed.feedbackId, 'fb_31');
  assert.equal(parsed.issueNumber, 31);
  assert.deepEqual(parsed.suggestedFiles, ['src/components/FeedbackComposer.tsx']);
});

test('runDualModeFix without GEMINI_API_KEY uses AGY-quota-first mode, labels agy-auto-fix-ready, and posts real files', async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const mockExec = (cmd, args) => {
    assert.equal(cmd, 'npm');
    assert.deepEqual(args, ['run', 'build']);
    return 'built';
  };

  const result = await runDualModeFix({
    repoRoot: REPO_ROOT,
    env: {
      GITHUB_REPOSITORY: 'joeyspinny/SOURCES-Bible-Mobile',
      GITHUB_TOKEN: 'ghs_test_token',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_RUN_ID: '12345',
      PAYLOAD_JSON: JSON.stringify({
        feedbackId: 'fb_29',
        title: 'Search result scroll offset cuts off Judges 15:16',
        summary: 'Target verse clipped under top fade mask.',
        suggestedFiles: ['src/components/FakeScrollView.tsx'],
        issueNumber: 29,
      }),
    },
    fetchImpl: mockFetch,
    execImpl: mockExec,
  });

  assert.equal(result.mode, 'agy-quota-first');
  assert.equal(result.buildPassed, true);
  assert.ok(result.ignoredHallucinatedFiles.includes('src/components/FakeScrollView.tsx'));
  assert.ok(result.matchedFiles.includes('src/components/FloatingScrollReader.tsx'));

  const labelCall = calls.find((c) => c.url.endsWith('/issues/29/labels'));
  assert.ok(labelCall);
  assert.deepEqual(labelCall.body, { labels: ['agy-auto-fix-ready'] });

  const commentCall = calls.find((c) => c.url.endsWith('/issues/29/comments'));
  assert.ok(commentCall);
  assert.match(commentCall.body.body, /agy-auto-fix-ready/);
  assert.match(commentCall.body.body, /src\/components\/FloatingScrollReader\.tsx/);
});

test('applySurgicalEdits applies unique edits on temp repo and rejects non-existent paths', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-fix-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'src/demo.ts'), 'export const val = 1;\n', 'utf8');
    const allowed = new Set(['src/demo.ts']);
    const res = applySurgicalEdits(
      tmpDir,
      [
        { path: 'src/demo.ts', search: 'val = 1', replace: 'val = 2' },
        { path: 'src/hallucinated.ts', search: 'a', replace: 'b' },
      ],
      allowed,
    );
    assert.deepEqual(res.applied, ['src/demo.ts']);
    assert.equal(res.rejected.length, 1);
    assert.equal(fs.readFileSync(path.join(tmpDir, 'src/demo.ts'), 'utf8'), 'export const val = 2;\n');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
