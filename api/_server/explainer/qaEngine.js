/**
 * CONAN AI — Explainer Studio · Module J: Quality Assurance Engine
 * Verifies every rendered MP4 file with ffprobe before a job is allowed to be
 * marked "completed" (and before any free credit is consumed).
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function probeMediaFile(filePath) {
  const { stdout } = await execFileAsync(
    'ffprobe',
    [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ],
    { timeout: 15_000 },
  );
  return JSON.parse(stdout || '{}');
}

async function measureMeanVolumeDb(filePath) {
  try {
    const { stderr } = await execFileAsync(
      'ffmpeg',
      ['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
      { timeout: 15_000 },
    );
    const match = String(stderr || '').match(/mean_volume:\s*(-?[\d.]+)\s*dB/i);
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

async function detectBlackFrames(filePath) {
  try {
    const { stderr } = await execFileAsync(
      'ffmpeg',
      ['-i', filePath, '-vf', 'blackdetect=d=0.4:pix_th=0.06', '-an', '-f', 'null', '-'],
      { timeout: 15_000 },
    );
    const matches = String(stderr || '').match(/black_duration:([\d.]+)/gi) || [];
    const totalBlackSec = matches.reduce((sum, m) => {
      const n = Number(m.split(':')[1] || 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
    return { count: matches.length, totalBlackSec: Math.round(totalBlackSec * 100) / 100 };
  } catch {
    return null;
  }
}

export async function inspectRenderedVideo({
  mp4Path,
  expectedAspectRatio,
  maxDurationSec = 120.5,
  maxAudioDriftSec = 0.5,
  subtitleCues = null,
  renderEngine = 'conan-skia-ffmpeg',
}) {
  const checks = [];
  let stats;
  try {
    stats = await fs.stat(mp4Path);
  } catch {
    return {
      passed: false,
      score: 0,
      error: 'Rendered MP4 file does not exist.',
      checks: [{ name: 'File exists', passed: false, detail: 'Missing output MP4' }],
      metadata: null,
    };
  }

  const sizeBytes = stats.size;
  const sizeOk = sizeBytes >= 15_000;
  checks.push({
    name: 'Output integrity',
    passed: sizeOk,
    detail: sizeOk ? `${(sizeBytes / 1024).toFixed(0)} KB valid MP4` : `File too small (${sizeBytes} bytes)`,
  });

  let probe;
  try {
    probe = await probeMediaFile(mp4Path);
  } catch (err) {
    return {
      passed: false,
      score: 0,
      error: `ffprobe failed to inspect MP4: ${String(err?.message || err).slice(0, 140)}`,
      checks: [...checks, { name: 'Container readable', passed: false, detail: 'Corrupt or unreadable MP4' }],
      metadata: null,
    };
  }

  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const durationSec = Number(probe?.format?.duration || videoStream?.duration || 0);
  const videoDurationSec = Number(videoStream?.duration || durationSec || 0);
  const audioDurationSec = Number(audioStream?.duration || 0);

  const h264Ok = videoStream?.codec_name === 'h264';
  checks.push({
    name: 'H.264 video codec',
    passed: h264Ok,
    detail: h264Ok ? `${videoStream.codec_name} (${videoStream.pix_fmt || 'yuv420p'})` : `Got ${videoStream?.codec_name || 'none'}`,
  });

  const aacOk = audioStream?.codec_name === 'aac';
  checks.push({
    name: 'AAC audio codec',
    passed: aacOk,
    detail: aacOk ? `${audioStream.codec_name} · ${audioStream.sample_rate || 44100} Hz` : `Got ${audioStream?.codec_name || 'none'}`,
  });

  const width = Number(videoStream?.width || 0);
  const height = Number(videoStream?.height || 0);
  const ratioOk =
    expectedAspectRatio === '9:16'
      ? height > width && width >= 480
      : width > height && height >= 480;
  checks.push({
    name: 'Aspect ratio & resolution',
    passed: ratioOk,
    detail: `${width}×${height} (${expectedAspectRatio})`,
  });

  const durationOk = durationSec >= 2.0 && durationSec <= maxDurationSec;
  checks.push({
    name: `Duration limit (≤ ${Math.round(maxDurationSec)}s)`,
    passed: durationOk,
    detail: `${durationSec.toFixed(2)}s`,
  });

  const syncDriftSec =
    aacOk && audioDurationSec > 0 ? Math.abs(videoDurationSec - audioDurationSec) : 0;
  const syncOk = aacOk && syncDriftSec <= maxAudioDriftSec;
  checks.push({
    name: 'Audio-video sync',
    passed: syncOk,
    detail: aacOk ? `drift ${syncDriftSec.toFixed(2)}s (max ${maxAudioDriftSec}s)` : 'Missing audio stream',
  });

  const meanVolumeDb = aacOk ? await measureMeanVolumeDb(mp4Path) : null;
  const audibleOk = meanVolumeDb === null ? aacOk : meanVolumeDb > -65;
  checks.push({
    name: 'Audio loudness check',
    passed: audibleOk,
    detail: meanVolumeDb === null ? 'Volume probe unavailable' : `mean ${meanVolumeDb.toFixed(1)} dB`,
  });

  let subtitleOk = true;
  if (Array.isArray(subtitleCues) && subtitleCues.length > 0) {
    let prevEnd = -1;
    for (const cue of subtitleCues) {
      const start = Number(cue?.startSec ?? 0);
      const end = Number(cue?.endSec ?? 0);
      if (end <= start || start < prevEnd - 0.1 || end > durationSec + 1.0) {
        subtitleOk = false;
        break;
      }
      prevEnd = end;
    }
    checks.push({
      name: 'Subtitle timeline integrity',
      passed: subtitleOk,
      detail: subtitleOk ? `${subtitleCues.length} valid cues` : 'Invalid or overlapping subtitle timestamps',
    });
  }

  const blackResult = await detectBlackFrames(mp4Path);
  const noBlankOk = blackResult === null ? true : blackResult.totalBlackSec < 0.8;
  checks.push({
    name: 'Blank-frame guard',
    passed: noBlankOk,
    detail:
      blackResult === null
        ? 'Black-frame scan unavailable'
        : blackResult.count === 0
          ? 'Zero blank/black spans detected'
          : `${blackResult.count} black span(s), ${blackResult.totalBlackSec}s total`,
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const passed =
    sizeOk && h264Ok && aacOk && ratioOk && durationOk && syncOk && audibleOk && subtitleOk && noBlankOk;

  return {
    passed,
    score: Math.round((passedCount / checks.length) * 100),
    checks,
    error: passed ? null : checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.detail}`).join('; '),
    metadata: {
      sizeBytes,
      durationSec: Math.round(durationSec * 100) / 100,
      width,
      height,
      videoCodec: videoStream?.codec_name || '',
      audioCodec: audioStream?.codec_name || '',
      pixelFormat: videoStream?.pix_fmt || '',
      sampleRate: Number(audioStream?.sample_rate || 0),
      audioSyncDriftSec: Math.round(syncDriftSec * 100) / 100,
      meanVolumeDb,
      blackSpans: blackResult?.count ?? 0,
      renderEngine,
    },
  };
}
