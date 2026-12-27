/**
 * CONAN AI — Explainer Studio · Async Production Job Orchestrator
 * Manages queued/running/completed/failed video jobs with real backend stage
 * progress, concurrency limits (max 1 active FFmpeg render on 2 vCPU),
 * cleanup TTL, QA verification gate, and strict credit commit/release.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import {
  commitVideoGeneration,
  getVideoAllowanceSnapshot,
  releaseVideoGeneration,
  reserveVideoGeneration,
} from '../videoCreditService.js';
import { getVideoQualityProfile } from '../subscriptionConfig.js';
import { analyzeExplainerRequest } from './requestUnderstandingEngine.js';
import { runExplainerResearch } from './researchFactCheckEngine.js';
import { generateExplainerScript } from './scriptwritingEngine.js';
import { buildExplainerStoryboard } from './storyboardEngine.js';
import { synchronizeAudioAndStoryboard } from './audioSyncEngine.js';
import { generateStoryboardNarration } from './voiceEngine.js';
import { isFfmpegAvailable, renderExplainerToMp4 } from './videoRenderer.js';
import { inspectRenderedVideo } from './qaEngine.js';

export const EXPLAINER_PIPELINE_STAGES = Object.freeze([
  { id: 'understanding', label: 'Understanding request & concepts' },
  { id: 'researching', label: 'Fact-checking core concepts' },
  { id: 'scripting', label: 'Writing 30s narration script' },
  { id: 'storyboarding', label: 'Designing scene storyboard' },
  { id: 'generating_voice', label: 'Generating human voice narration' },
  { id: 'syncing_audio', label: 'Synchronizing audio, SFX & captions' },
  { id: 'rendering_video', label: 'Rendering H.264 MP4 motion graphics' },
  { id: 'quality_check', label: 'Inspecting video & audio integrity' },
]);

const MAX_RETAINED_JOBS = 40;
const JOB_TTL_MS = 45 * 60 * 1000;

const jobs = new Map();
let activeRenderCount = 0;

function cleanupExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of jobs.entries()) {
    if (now - job.createdAtMs > JOB_TTL_MS) {
      if (job.mp4Path) {
        void fs.unlink(job.mp4Path).catch(() => {});
      }
      jobs.delete(id);
    }
  }
  while (jobs.size > MAX_RETAINED_JOBS) {
    const oldest = jobs.keys().next().value;
    if (!oldest) break;
    const job = jobs.get(oldest);
    if (job?.mp4Path) {
      void fs.unlink(job.mp4Path).catch(() => {});
    }
    jobs.delete(oldest);
  }
}

export function serializeJobForClient(job) {
  if (!job) return null;
  return {
    jobId: job.jobId,
    status: job.status,
    stage: job.stage,
    stageIndex: job.stageIndex,
    totalStages: EXPLAINER_PIPELINE_STAGES.length,
    progressPct: job.progressPct,
    statusMessage: job.statusMessage,
    error: job.error || null,
    createdAtIso: job.createdAtIso,
    completedAtIso: job.completedAtIso || null,
    productionSummary: job.productionSummary || null,
    intent: job.intent || null,
    research: job.research || null,
    script: job.script || null,
    storyboard: job.storyboard
      ? {
          id: job.storyboard.id,
          title: job.storyboard.title,
          summaryLine: job.storyboard.summaryLine,
          domain: job.storyboard.domain,
          engineSelected: job.storyboard.engineSelected,
          language: job.storyboard.language,
          aspectRatio: job.storyboard.aspectRatio,
          totalDurationSec: job.storyboard.totalDurationSec,
          scenes: job.storyboard.scenes.map((sc) => ({
            id: sc.id,
            index: sc.index,
            role: sc.role,
            template: sc.template,
            headline: sc.headline,
            narration: sc.narration,
            caption: sc.caption,
            startSec: sc.startSec,
            durationSec: sc.durationSec,
          })),
        }
      : null,
    qaReport: job.qaReport || null,
    voiceMeta: job.voiceMeta || null,
    videoUrl: job.status === 'completed' ? `/api/conan/explainer/jobs/${job.jobId}/video` : null,
    downloadUrl:
      job.status === 'completed' ? `/api/conan/explainer/jobs/${job.jobId}/video?download=1` : null,
    captionsUrl:
      job.status === 'completed' ? `/api/conan/explainer/jobs/${job.jobId}/captions.srt` : null,
    qualityTier: job.qualityTier || 'high',
    credits:
      job.creditsAfter ||
      getVideoAllowanceSnapshot({ uid: job.uid, entitlement: job.entitlement || null }),
    completionReceipt: job.completionReceipt || null,
  };
}

export function getExplainerJob(jobId, uid) {
  const job = jobs.get(String(jobId || ''));
  if (!job) return null;
  if (job.uid !== uid) return null;
  return job;
}

export function listUserExplainerJobs(uid) {
  const list = [];
  for (const job of jobs.values()) {
    if (job.uid === uid) list.push(serializeJobForClient(job));
  }
  return list.sort((a, b) => String(b.createdAtIso).localeCompare(String(a.createdAtIso))).slice(0, 10);
}

function setStage(job, stageId, progressPct, statusMessage) {
  const idx = EXPLAINER_PIPELINE_STAGES.findIndex((s) => s.id === stageId);
  job.stage = stageId;
  job.stageIndex = idx >= 0 ? idx : job.stageIndex;
  job.progressPct = Math.max(job.progressPct, Math.min(99, progressPct));
  job.statusMessage = statusMessage;
}

async function executeExplainerPipeline(job, params) {
  activeRenderCount += 1;
  try {
    job.status = 'running';

    // Stage 1: Request Understanding
    setStage(job, 'understanding', 6, 'Analyzing topic, audience, language & aspect ratio...');
    const intent = analyzeExplainerRequest(params);
    job.intent = intent;

    // Stage 2: Research & Fact-Checking
    setStage(job, 'researching', 16, `Fact-checking ${intent.domain} concepts...`);
    const research = await runExplainerResearch(intent);
    job.research = research;

    // Stage 3: Scriptwriting (strict <= 30s budget)
    setStage(job, 'scripting', 28, `Writing ${intent.language === 'hinglish' ? 'Hinglish' : 'English'} 30s script...`);
    const script = await generateExplainerScript(intent, research);
    job.script = script;

    // Stage 4: Storyboard & Animation Selection
    setStage(job, 'storyboarding', 38, 'Selecting topic-specific animations & scene storyboard...');
    const storyboard = buildExplainerStoryboard({ intent, research, script });
    job.storyboard = storyboard;

    // Stage 5: Voice Generation (Gemini neural voices + Hinglish failover)
    setStage(job, 'generating_voice', 46, 'Synthesizing expressive human voice narration...');
    const voiceResult = await generateStoryboardNarration({
      storyboard,
      intent,
      onSceneProgress: (cur, total, title) => {
        const pct = 46 + Math.round((cur / total) * 20);
        setStage(job, 'generating_voice', pct, `Generating voice ${cur}/${total}: ${title}`);
      },
    });
    job.voiceMeta = {
      personaId: voiceResult.personaId,
      personaName: voiceResult.personaName,
      engine: voiceResult.engine,
      modelUsed: voiceResult.modelUsed,
      language: intent.language,
      styleLabel: intent.narrationStyleLabel,
    };

    // Stage 6: Audio Synchronization & Procedural Ambient Bed
    setStage(job, 'syncing_audio', 69, 'Locking scenes to exact voice timing & mixing ambient audio...');
    const synced = synchronizeAudioAndStoryboard({ storyboard, voiceResult });
    job.storyboard = synced.storyboard;
    job.srtCaptions = synced.srtCaptions;

    // Stage 7: Video Rendering via @napi-rs/canvas (Skia) + FFmpeg libx264/aac
    const qProfile = getVideoQualityProfile(params.qualityTier || 'high');
    setStage(
      job,
      'rendering_video',
      74,
      `Rendering ${qProfile.resolution} H.264 MP4 (${qProfile.label})...`,
    );
    const renderOut = await renderExplainerToMp4({
      jobId: job.jobId,
      storyboard: synced.storyboard,
      masterWavBuffer: synced.masterWavBuffer,
      quality: qProfile.resolution,
      fps: qProfile.fps,
      onProgress: (rPct) => {
        const pct = 74 + Math.round((rPct / 100) * 18);
        setStage(job, 'rendering_video', pct, `Encoding MP4 frames (${rPct}%)...`);
      },
    });
    job.mp4Path = renderOut.mp4Path;

    // Stage 8: Real ffprobe Quality Assurance
    setStage(job, 'quality_check', 94, 'Verifying H.264/AAC encoding, aspect ratio & duration...');
    const qa = await inspectRenderedVideo({
      mp4Path: renderOut.mp4Path,
      expectedAspectRatio: intent.aspectRatio,
    });
    job.qaReport = qa;

    if (!qa.passed) {
      throw new Error(`Video quality check failed: ${qa.error || 'Output verification failed.'}`);
    }

    // ONLY commit credit/allowance consumption AFTER QA passes!
    const commit = commitVideoGeneration({
      uid: job.uid,
      jobId: job.jobId,
      entitlement: job.entitlement || null,
    });
    job.creditsAfter = commit.credits;
    job.completionReceipt = commit.receipt;

    job.productionSummary = {
      title: script.title,
      domain: intent.domain,
      language: intent.language,
      aspectRatio: intent.aspectRatio,
      qualityTier: job.qualityTier || 'high',
      animationEngine: storyboard.engineSelected,
      scenesCount: synced.storyboard.scenes.length,
      durationSec: qa.metadata?.durationSec || synced.totalDurationSec,
      resolution: `${qa.metadata?.width}×${qa.metadata?.height}`,
      codecs: `${qa.metadata?.videoCodec?.toUpperCase()} / ${qa.metadata?.audioCodec?.toUpperCase()}`,
      voicePersona: voiceResult.personaName,
      voiceEngine: voiceResult.modelUsed,
      fileSizeKb: Math.round((qa.metadata?.sizeBytes || 0) / 1024),
    };

    job.status = 'completed';
    job.progressPct = 100;
    job.statusMessage = 'Verified MP4 ready to play and download.';
    job.completedAtIso = new Date().toISOString();
  } catch (err) {
    console.error(`[EXPLAINER STUDIO] Job ${job.jobId} failed:`, String(err?.message || err));
    // Clean up failed output file & release credit reservation WITHOUT charging
    if (job.mp4Path) {
      await fs.unlink(job.mp4Path).catch(() => {});
      job.mp4Path = null;
    }
    job.creditsAfter = releaseVideoGeneration({
      uid: job.uid,
      jobId: job.jobId,
      entitlement: job.entitlement || null,
    });
    job.status = 'failed';
    job.error = String(err?.message || 'Explainer video generation failed. No credit was charged.').slice(0, 260);
    job.statusMessage = 'Generation failed — no credit was deducted.';
  } finally {
    activeRenderCount = Math.max(0, activeRenderCount - 1);
  }
}

export function startExplainerJob({
  uid,
  entitlement = null,
  topic,
  documentText,
  language,
  aspectRatio,
  narrationStyle,
  voicePersonaId,
  qualityTier,
  quality = '720p',
  clientRequestId = '',
  firestoreFloor = 0,
}) {
  cleanupExpiredJobs();

  if (!isFfmpegAvailable()) {
    const err = new Error(
      'Server-side MP4 rendering requires FFmpeg, which is unavailable in this environment.',
    );
    err.statusCode = 503;
    throw err;
  }

  const resolvedQualityTier =
    qualityTier === 'low' || quality === '480p' ? 'low' : 'high';
  const isPriority = Boolean(entitlement?.features?.priorityRendering);
  const maxServerRenders = isPriority ? 2 : 1;

  if (activeRenderCount >= maxServerRenders) {
    const err = new Error(
      'Render queue is busy finishing another video. Please retry in a few seconds.',
    );
    err.statusCode = 429;
    throw err;
  }

  // Validate input BEFORE reserving any credit
  analyzeExplainerRequest({
    topic,
    documentText,
    language,
    aspectRatio,
    narrationStyle,
    voicePersonaId,
  });

  const jobId = `exp_${crypto.randomBytes(6).toString('hex')}`;
  const reservation = reserveVideoGeneration({
    uid,
    jobId,
    entitlement,
    qualityTier: resolvedQualityTier,
    clientRequestId,
    firestoreFloor,
  });

  if (!reservation.allowed) {
    if (reservation.duplicate && reservation.existingJobId) {
      const existing = getExplainerJob(reservation.existingJobId, uid);
      if (existing) {
        return { duplicate: true, job: serializeJobForClient(existing), credits: reservation.credits };
      }
    }
    const err = new Error(reservation.error || 'Cannot start video generation.');
    err.statusCode = reservation.rateLimited ? 429 : reservation.exhausted ? 403 : 409;
    err.credits = reservation.credits;
    throw err;
  }

  const job = {
    jobId,
    uid,
    entitlement,
    qualityTier: resolvedQualityTier,
    status: 'queued',
    stage: 'understanding',
    stageIndex: 0,
    progressPct: 2,
    statusMessage: isPriority
      ? 'Starting priority autonomous production pipeline...'
      : 'Starting autonomous production pipeline...',
    createdAtMs: Date.now(),
    createdAtIso: new Date().toISOString(),
    completedAtIso: null,
    error: null,
    intent: null,
    research: null,
    script: null,
    storyboard: null,
    qaReport: null,
    voiceMeta: null,
    productionSummary: null,
    mp4Path: null,
    srtCaptions: '',
    creditsAfter: reservation.credits,
    completionReceipt: null,
  };

  jobs.set(jobId, job);

  // Run async pipeline detached from HTTP response
  void executeExplainerPipeline(job, {
    topic,
    documentText,
    language,
    aspectRatio,
    narrationStyle,
    voicePersonaId,
    qualityTier: resolvedQualityTier,
    quality: getVideoQualityProfile(resolvedQualityTier).resolution,
  });

  return { duplicate: false, job: serializeJobForClient(job), credits: reservation.credits };
}
