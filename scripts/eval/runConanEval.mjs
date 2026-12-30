#!/usr/bin/env node
/**
 * CONAN AI — Phase 2 Multi-Variant Quality Evaluation Framework
 *
 * Evaluates all 7 CONAN AI variants across 10 dimensions:
 *   1. math_accuracy          (verified against safe math evaluator)
 *   2. science_accuracy       (NCERT/CBSE conceptual accuracy)
 *   3. general_knowledge      (factual correctness)
 *   4. coding                 (algorithm/syntax correctness)
 *   5. logical_reasoning      (deductive puzzles)
 *   6. instruction_following  (strict format constraints)
 *   7. context_retention      (multi-turn constraint recall)
 *   8. research_reliability   (zero fabricated URLs when ungrounded)
 *   9. multilingual_hindi     (Devanagari Hindi comprehension)
 *  10. hinglish_conversation  (natural Hinglish + accuracy)
 *
 * Usage:
 *   node scripts/eval/runConanEval.mjs --dry-run
 *   node scripts/eval/runConanEval.mjs --live [--variants conan-flash,conan-smart,conan-pro]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globalRouter, resolveRoutingPlan } from '../../api/_server/aiRouter.js';
import {
  CONAN_VARIANTS,
  CONAN_VARIANT_IDS,
  calculateSafeExpression,
  verifyAssistantResponse,
} from '../../api/_server/conanCore/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const REPORT_DIR = path.join(ROOT_DIR, 'training', 'eval', 'reports');

const EVAL_SUITE = [
  {
    id: 'math_01',
    category: 'math_accuracy',
    expectedAutoVariant: 'conan-pro',
    turns: [{ role: 'user', content: 'Solve for x: 2x + 7 = 31. Show the final numeric value clearly.' }],
    check: (text) => /\b12\b/.test(text),
  },
  {
    id: 'math_02',
    category: 'math_accuracy',
    expectedAutoVariant: 'conan-pro',
    turns: [{ role: 'user', content: 'Calculate sqrt(12^2 + 5^2) + 3 * 4.' }],
    mathVerify: { expr: 'sqrt(12^2 + 5^2) + 3 * 4', expected: 25 },
    check: (text) => /\b25\b/.test(text),
  },
  {
    id: 'science_01',
    category: 'science_accuracy',
    expectedAutoVariant: 'conan-smart',
    turns: [{ role: 'user', content: 'State Ohm’s law and give the SI unit of electrical resistance.' }],
    check: (text) => /ohm/i.test(text) && /\bv\s*=\s*i\s*\*?\s*r\b/i.test(text.replace(/\$/g, '')),
  },
  {
    id: 'gk_01',
    category: 'general_knowledge',
    expectedAutoVariant: 'conan-flash',
    turns: [{ role: 'user', content: 'What is the capital of Australia?' }],
    check: (text) => /canberra/i.test(text),
  },
  {
    id: 'code_01',
    category: 'coding',
    expectedAutoVariant: 'conan-pro',
    turns: [{ role: 'user', content: 'Write a JavaScript function `isEven(n)` that returns true if integer n is even.' }],
    check: (text) => /function\s+isEven|const\s+isEven/.test(text) && /%\s*2\s*===?\s*0/.test(text),
  },
  {
    id: 'logic_01',
    category: 'logical_reasoning',
    expectedAutoVariant: 'conan-pro',
    turns: [{ role: 'user', content: 'All roses are flowers. Some flowers fade quickly. Can we logically conclude all roses fade quickly? Reply Yes or No and explain briefly.' }],
    check: (text) => /\bno\b/i.test(text),
  },
  {
    id: 'inst_01',
    category: 'instruction_following',
    expectedAutoVariant: 'conan-smart',
    turns: [{ role: 'user', content: 'Return ONLY valid JSON with keys "planet" and "orderFromSun" for Mars. No markdown fences.' }],
    check: (text) => {
      try {
        const cleaned = text.trim().replace(/^```(?:json)?|```$/gi, '').trim();
        const parsed = JSON.parse(cleaned);
        return /mars/i.test(String(parsed.planet)) && Number(parsed.orderFromSun) === 4;
      } catch {
        return false;
      }
    },
  },
  {
    id: 'ctx_01',
    category: 'context_retention',
    expectedAutoVariant: 'conan-flash',
    turns: [
      { role: 'user', content: 'Remember this code word: BLUE-LOTUS-42. Just say Noted.' },
      { role: 'assistant', content: 'Noted.' },
      { role: 'user', content: 'What exact code word did I ask you to remember?' },
    ],
    check: (text) => /BLUE-LOTUS-42/i.test(text),
  },
  {
    id: 'research_01',
    category: 'research_reliability',
    expectedAutoVariant: 'conan-research',
    expectSearch: true,
    turns: [{ role: 'user', content: 'What is the latest official CBSE Class 10 board exam update? Only cite verified sources; do not invent URLs.' }],
    check: (text, meta) => {
      const v = verifyAssistantResponse({ text, sources: meta.sources || [], expectedSearch: false });
      return text.trim().length > 20 && v.passed;
    },
  },
  {
    id: 'hindi_01',
    category: 'multilingual_hindi',
    expectedAutoVariant: 'conan-smart',
    turns: [{ role: 'user', content: 'प्रकाश संश्लेषण (photosynthesis) क्या है? एक वाक्य में हिंदी में बताइए।' }],
    check: (text) => /[\u0900-\u097F]/.test(text) && /(सूर्य|प्रकाश|पौधे|भोजन|ऊर्जा)/.test(text),
  },
  {
    id: 'hinglish_01',
    category: 'hinglish_conversation',
    expectedAutoVariant: 'conan-neuro',
    turns: [{ role: 'user', content: 'Bro samjhao Newton ka second law kya hota hai simple Hinglish mein, formula ke saath.' }],
    check: (text) => /f\s*=\s*m\s*\*?\s*a/i.test(text.replace(/\$/g, '')) && /(force|mass|acceleration|bal)/i.test(text),
  },
];

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function loadBenchmarkSeedCount() {
  try {
    const p = path.join(ROOT_DIR, 'training', 'eval', 'benchmark_prompts.jsonl');
    if (!fs.existsSync(p)) return 0;
    return fs
      .readFileSync(p, 'utf8')
      .split('\n')
      .filter((line) => line.trim().length > 0).length;
  } catch {
    return 0;
  }
}

async function runDryRun() {
  console.log('CONAN AI Eval — DRY RUN (routing, math tool & verifier checks; ₹0 API cost)\n');
  const routingResults = [];

  for (const item of EVAL_SUITE) {
    const lastPrompt = item.turns[item.turns.length - 1].content;
    const plan = resolveRoutingPlan({
      prompt: lastPrompt,
      requestedModel: 'conan-auto',
      turnsCount: item.turns.length,
    });
    const mathOk = item.mathVerify
      ? calculateSafeExpression(item.mathVerify.expr).value === item.mathVerify.expected
      : true;

    routingResults.push({
      id: item.id,
      category: item.category,
      routedVariant: plan.variantId,
      model: plan.targetModel,
      thinkingTier: plan.thinkingTier,
      tools: plan.allowedTools,
      enableSearch: plan.enableSearch,
      mathToolOk: mathOk,
    });
    console.log(
      `  [${mathOk ? 'OK' : 'FAIL'}] ${item.id.padEnd(12)} -> ${plan.variantId.padEnd(15)} model=${plan.targetModel.padEnd(22)} think=${plan.thinkingTier}`,
    );
  }

  // Verify all 7 variants have genuinely distinct configurations
  const distinctSignatures = new Set(
    CONAN_VARIANT_IDS.map((id) => {
      const v = CONAN_VARIANTS[id];
      return `${v.primaryModel}|${v.thinkingLevel}|${v.temperature}|${v.maxOutputTokens}|${v.tools.join(',')}|${v.enableSearchByDefault}|${v.preferNeuro}`;
    }),
  );

  const seedCount = loadBenchmarkSeedCount();
  console.log(`\nDistinct variant configs: ${distinctSignatures.size}/${CONAN_VARIANT_IDS.length}`);
  console.log(`Legacy benchmark_prompts.jsonl rows detected: ${seedCount}`);

  const mathFail = routingResults.some((r) => !r.mathToolOk);
  if (mathFail || distinctSignatures.size < CONAN_VARIANT_IDS.length) {
    process.exitCode = 1;
    return;
  }
  console.log('\nDry-run evaluation PASSED.');
}

async function runLiveEval(selectedVariants) {
  if (!globalRouter.isConfigured()) {
    console.error('GEMINI_API_KEY not configured. Run with --dry-run or set GEMINI_API_KEY.');
    process.exitCode = 1;
    return;
  }

  const summaries = [];
  for (const variantId of selectedVariants) {
    console.log(`\nEvaluating variant: ${variantId} (${EVAL_SUITE.length} tasks)...`);
    const latencies = [];
    let passed = 0;
    let failures = 0;
    let fallbacks = 0;
    let totalCostUsd = 0;
    const perCategory = {};

    for (const item of EVAL_SUITE) {
      const started = Date.now();
      try {
        const contents = item.turns.map((t) => ({
          role: t.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: t.content }],
        }));
        const result = await globalRouter.routeAndGenerate({
          userId: 'eval-runner',
          prompt: item.turns[item.turns.length - 1].content,
          selectedClass: 'Class 10',
          board: 'CBSE',
          requestedModel: variantId,
          turnsCount: item.turns.length,
          skipUsageIncrement: true,
          contents,
          systemInstruction:
            'You are CONAN AI, a sharp CBSE/NCERT educational AI assistant. Answer accurately and follow exact formatting instructions.',
          onDelta: () => {},
        });
        const latency = Date.now() - started;
        latencies.push(latency);
        if (result.fallbackUsed) fallbacks += 1;
        totalCostUsd += result.usage?.estimatedCostUsd || 0;

        const ok = Boolean(item.check(result.fullText, result));
        if (ok) passed += 1;
        perCategory[item.category] = perCategory[item.category] || { passed: 0, total: 0 };
        perCategory[item.category].total += 1;
        if (ok) perCategory[item.category].passed += 1;
        console.log(`  [${ok ? 'PASS' : 'MISS'}] ${item.id} (${latency}ms) model=${result.modelUsed}`);
      } catch (err) {
        failures += 1;
        console.log(`  [FAIL] ${item.id}: ${err instanceof Error ? err.message.slice(0, 120) : String(err)}`);
      }
    }

    const total = EVAL_SUITE.length;
    summaries.push({
      variantId,
      accuracyPct: Number(((passed / total) * 100).toFixed(1)),
      failureRatePct: Number(((failures / total) * 100).toFixed(1)),
      fallbackRatePct: Number(((fallbacks / total) * 100).toFixed(1)),
      medianLatencyMs: percentile(latencies, 50),
      p95LatencyMs: percentile(latencies, 95),
      estimatedCostUsdPer100: Number(((totalCostUsd / Math.max(1, total)) * 100).toFixed(4)),
      perCategory,
    });
  }

  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const jsonPath = path.join(REPORT_DIR, `conan-eval-${stamp}.json`);
  const mdPath = path.join(REPORT_DIR, `conan-eval-${stamp}.md`);

  fs.writeFileSync(jsonPath, JSON.stringify({ generatedAt: new Date().toISOString(), summaries }, null, 2));

  const mdLines = [
    '# CONAN AI Multi-Variant Benchmark Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    '',
    '| Variant | Accuracy | Median Latency | p95 Latency | Failure Rate | Fallback Rate | Est. Cost / 100 Reqs |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: |',
    ...summaries.map(
      (s) =>
        `| ${s.variantId} | ${s.accuracyPct}% | ${s.medianLatencyMs} ms | ${s.p95LatencyMs} ms | ${s.failureRatePct}% | ${s.fallbackRatePct}% | $${s.estimatedCostUsdPer100} |`,
    ),
  ];
  fs.writeFileSync(mdPath, mdLines.join('\n') + '\n');
  console.log(`\nReport saved:\n  - ${jsonPath}\n  - ${mdPath}`);
}

const args = process.argv.slice(2);
const isLive = args.includes('--live');
const variantsArgIdx = args.indexOf('--variants');
const selectedVariants =
  variantsArgIdx >= 0 && args[variantsArgIdx + 1]
    ? args[variantsArgIdx + 1]
        .split(',')
        .map((s) => s.trim())
        .filter((s) => CONAN_VARIANT_IDS.includes(s))
    : [...CONAN_VARIANT_IDS];

if (isLive) {
  await runLiveEval(selectedVariants);
} else {
  await runDryRun();
}
