/**
 * CONAN AI — Explainer Studio · Module D: Storyboard Generator
 * Transforms the fact-checked script into a rich visual storyboard with
 * domain-tailored animation templates, labels, metrics, equations, and transitions.
 */

import crypto from 'node:crypto';
import {
  selectCameraMove,
  selectDomainTheme,
  selectSceneTemplate,
  selectTransition,
} from './animationSelector.js';
import { sanitizeExplainerText } from './requestUnderstandingEngine.js';

function extractCodeSnippet(topic, domain) {
  if (domain !== 'technology') return [];
  const t = String(topic || '').toLowerCase();
  if (/blockchain|hash|ledger|crypto/.test(t)) {
    return [
      'block = {',
      '  data: "Alice -> Bob: 2",',
      '  prev: sha256(block_n_1),',
      '  hash: sha256(payload)',
      '}',
    ];
  }
  if (/neural|ai|machine learning|llm/.test(t)) {
    return [
      'x = input_vector',
      'h = relu(W1 @ x + b1)',
      'y = softmax(W2 @ h + b2)',
      'loss = cross_entropy(y, target)',
      'weights -= lr * grad(loss)',
    ];
  }
  return [
    'function explain(input) {',
    '  const tokens = parse(input);',
    '  const state = process(tokens);',
    '  return synthesize(state);',
    '}',
  ];
}

function deriveLabelsForScene(scene, research, idx) {
  const stepPool = research.timelineOrSteps || [];
  if (stepPool.length > 0) {
    const start = idx % stepPool.length;
    const picked = [];
    for (let i = 0; i < Math.min(4, stepPool.length); i++) {
      const entry = stepPool[(start + i) % stepPool.length];
      const text = typeof entry === 'string' ? entry : entry?.label || entry?.detail || '';
      if (text) picked.push(String(text).trim().slice(0, 26));
    }
    if (picked.length > 0) return picked;
  }
  return (research.keyFacts || [])
    .slice(0, 3)
    .map((f) => String(f || '').split(/[.,;:]/)[0].trim().slice(0, 26))
    .filter(Boolean);
}

export function buildExplainerStoryboard({ intent, research, script }) {
  const theme = selectDomainTheme(intent.domain);
  const codeLines = extractCodeSnippet(intent.topic, intent.domain);

  let cursor = 0;
  const scenes = script.segments.map((seg, idx) => {
    const template = selectSceneTemplate({
      domain: intent.domain,
      role: seg.role,
      sceneIndex: idx,
      topicText: `${intent.topic} ${research.coreConcept}`,
    });

    const durationSec = Math.max(3.2, Math.min(8.0, Number(seg.estimatedDurationSec) || 5.0));
    const startSec = Math.round(cursor * 100) / 100;
    cursor += durationSec;

    const paletteCycle = [theme.primary, theme.secondary, theme.highlight];
    const accentColor = paletteCycle[idx % paletteCycle.length];

    const labels = deriveLabelsForScene(seg, research, idx);
    const equation =
      research.formulaOrKeyTerm ||
      (intent.domain === 'math' ? 'f(x) = ax² + bx + c' : intent.domain === 'science' ? 'F = m · a' : '');

    const heartStages = ['exterior', 'chambers', 'pulmonary_flow', 'valves', 'systemic_flow', 'recap'];
    const heartStage =
      template === 'heart_anatomy'
        ? seg.role === 'outro'
          ? 'recap'
          : heartStages[idx % heartStages.length]
        : null;

    const sceneAccent =
      template === 'heart_anatomy'
        ? heartStage === 'pulmonary_flow'
          ? '#38bdf8'
          : heartStage === 'valves'
            ? '#fbbf24'
            : heartStage === 'systemic_flow'
              ? '#f43f5e'
              : heartStage === 'recap'
                ? '#10b981'
                : '#ef4444'
        : accentColor;

    return {
      id: `exp_s${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
      index: idx,
      role: seg.role,
      template,
      heartStage,
      headline: sanitizeExplainerText(seg.headline, 44),
      kicker:
        idx === 0
          ? template === 'heart_anatomy'
            ? '3D ANATOMY & CIRCULATION'
            : theme.label.toUpperCase()
          : seg.role === 'outro'
            ? 'KEY TAKEAWAY'
            : `PART ${idx + 1} · ${seg.role.toUpperCase()}`,
      narration: seg.narration,
      caption: seg.caption || seg.narration,
      emotion: seg.emotion || intent.defaultEmotion,
      startSec,
      durationSec,
      accentColor: sceneAccent,
      cameraMove: selectCameraMove(idx),
      transition: selectTransition(idx, intent.domain),
      letterbox: intent.domain === 'cinematic',
      labels,
      equation,
      keyPoint: sanitizeExplainerText(
        research.keyFacts[idx % research.keyFacts.length] || research.coreConcept,
        110,
      ),
      timelineItems: (research.timelineOrSteps || []).slice(0, 4),
      codeLines: template === 'code_walkthrough' ? codeLines : [],
      sfx: idx === 0 ? 'rise' : seg.role === 'outro' ? 'chime' : 'whoosh',
    };
  });

  return {
    id: `exp_sb_${crypto.randomBytes(4).toString('hex')}`,
    title: script.title,
    summaryLine: script.summaryLine,
    domain: intent.domain,
    theme,
    engineSelected: theme.engineName,
    language: intent.language,
    aspectRatio: intent.aspectRatio,
    totalDurationSec: Math.round(cursor * 100) / 100,
    scenes,
  };
}
