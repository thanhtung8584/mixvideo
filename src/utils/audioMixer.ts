import {
  AudioMixConfig,
  AudioTrackItem,
  AudioTrackRole,
  UploadedImageItem,
} from '../types/video';

export interface ScheduledAudioSegment {
  id: string;
  trackId: string;
  trackName: string;
  role: AudioTrackRole;
  audioBuffer: AudioBuffer;
  anchoredImageId: string | null;
  timelineStart: number; // seconds on project timeline
  timelineEnd: number; // seconds on project timeline
  bufferOffset: number; // start offset inside audioBuffer (for looped clips)
  playDuration: number;
  volumeGain: number; // 0..1.5
  fadeIn: number; // seconds
  fadeOut: number; // seconds
}

export interface DuckingInterval {
  start: number;
  end: number;
}

export interface AudioMixPlan {
  segments: ScheduledAudioSegment[];
  duckingIntervals: DuckingInterval[];
  totalDuration: number;
}

export async function decodeAudioFile(file: File): Promise<{
  duration: number;
  audioBuffer: AudioBuffer;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const decodeCtx = new AudioCtx();
  try {
    const audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
    return {
      duration: audioBuffer.duration,
      audioBuffer,
    };
  } finally {
    decodeCtx.close().catch(() => {});
  }
}

export async function tryDecodeVideoAudio(file: File): Promise<AudioBuffer | null> {
  try {
    const { audioBuffer } = await decodeAudioFile(file);
    if (audioBuffer.numberOfChannels > 0 && audioBuffer.duration > 0.05) {
      return audioBuffer;
    }
    return null;
  } catch {
    return null;
  }
}

function mergeIntervals(intervals: DuckingInterval[], bridgeGap = 0.35): DuckingInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: DuckingInterval[] = [{ ...sorted[0] }];

  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.start <= prev.end + bridgeGap) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Computes exact timeline segments, fades, crossfades, micro-fades (anti-pop),
 * and ducking intervals for either 'layer' or 'sequential' mode.
 */
export function buildAudioMixPlan(
  tracks: AudioTrackItem[],
  config: AudioMixConfig
): AudioMixPlan {
  const active = tracks.filter((t) => t.enabled && t.duration > 0.05);
  if (active.length === 0) {
    return { segments: [], duckingIntervals: [], totalDuration: 0 };
  }

  const microFade = Math.max(0.03, Math.min(0.08, config.microFadeMs / 1000));
  const segments: ScheduledAudioSegment[] = [];

  if (config.mode === 'sequential') {
    let cursor = 0;

    for (let i = 0; i < active.length; i++) {
      const track = active[i];
      const dur = track.duration;
      const prevTrack = i > 0 ? active[i - 1] : null;
      const nextTrack = i < active.length - 1 ? active[i + 1] : null;

      // In sequential mode: if gap === 0 and crossfade > 0, overlap gently; if gap > 0, leave breathing pause
      const useCrossfade =
        i > 0 && config.gapSeconds <= 0.01 && config.crossfadeSeconds > 0.02;
      const overlap = useCrossfade
        ? Math.min(config.crossfadeSeconds, dur * 0.4, (prevTrack?.duration ?? dur) * 0.4)
        : 0;

      const start = Math.max(0, cursor - overlap);
      const end = start + dur;

      const baseFadeIn =
        i === 0
          ? Math.max(microFade, Math.min(config.fadeInSeconds, dur * 0.35))
          : useCrossfade
            ? Math.max(microFade, overlap)
            : Math.max(microFade, Math.min(config.fadeInSeconds, dur * 0.35));

      const nextUseCrossfade =
        Boolean(nextTrack) && config.gapSeconds <= 0.01 && config.crossfadeSeconds > 0.02;
      const nextOverlap =
        nextUseCrossfade && nextTrack
          ? Math.min(config.crossfadeSeconds, dur * 0.4, nextTrack.duration * 0.4)
          : 0;

      const baseFadeOut = !nextTrack
        ? Math.max(microFade, Math.min(config.fadeOutSeconds, dur * 0.35))
        : nextUseCrossfade
          ? Math.max(microFade, nextOverlap)
          : Math.max(microFade, Math.min(config.fadeOutSeconds, dur * 0.35));

      segments.push({
        id: `${track.id}-seq-${i}`,
        trackId: track.id,
        trackName: track.name,
        role: track.role,
        audioBuffer: track.audioBuffer,
        anchoredImageId: track.anchoredImageId,
        timelineStart: start,
        timelineEnd: end,
        bufferOffset: 0,
        playDuration: dur,
        volumeGain: Math.max(0, Math.min(1.5, track.volume / 100)),
        fadeIn: Math.min(baseFadeIn, dur * 0.48),
        fadeOut: Math.min(baseFadeOut, dur * 0.48),
      });

      cursor = end + (nextTrack && config.gapSeconds > 0.01 ? config.gapSeconds : 0);
    }

    const totalDuration = segments.reduce(
      (maxEnd, s) => Math.max(maxEnd, s.timelineEnd),
      0
    );
    const mainIntervals = mergeIntervals(
      segments
        .filter((s) => s.role === 'main')
        .map((s) => ({ start: s.timelineStart, end: s.timelineEnd }))
    );

    return {
      segments,
      duckingIntervals: config.duckingEnabled ? mainIntervals : [],
      totalDuration,
    };
  }

  // 'layer' mode: determine base project duration from non-looping tracks (or all tracks if all loop)
  const nonLooping = active.filter(
    (t) => !(t.role === 'background' && t.loopToProjectEnd)
  );
  const referenceTracks = nonLooping.length > 0 ? nonLooping : active;
  const totalDuration = referenceTracks.reduce((maxEnd, t) => {
    const st = Math.max(0, t.startOffsetSeconds || 0);
    return Math.max(maxEnd, st + t.duration);
  }, 0);

  for (const track of active) {
    const startBase = Math.max(0, track.startOffsetSeconds || 0);
    const vol = Math.max(0, Math.min(1.5, track.volume / 100));

    if (track.role === 'background' && track.loopToProjectEnd && totalDuration > startBase) {
      let loopCursor = startBase;
      let loopIdx = 0;
      const loopCrossfade = Math.min(0.6, track.duration * 0.2);

      while (loopCursor < totalDuration - 0.05 && loopIdx < 500) {
        const remaining = totalDuration - loopCursor;
        const playDur = Math.min(track.duration, remaining);
        const isFirst = loopIdx === 0;
        const isLast = loopCursor + playDur >= totalDuration - 0.05;

        const fadeIn = isFirst
          ? Math.max(microFade, Math.min(0.4, playDur * 0.3))
          : Math.max(microFade, Math.min(loopCrossfade, playDur * 0.35));
        const fadeOut = isLast
          ? Math.max(microFade, Math.min(0.6, playDur * 0.35))
          : Math.max(microFade, Math.min(loopCrossfade, playDur * 0.35));

        segments.push({
          id: `${track.id}-loop-${loopIdx}`,
          trackId: track.id,
          trackName: track.name,
          role: track.role,
          audioBuffer: track.audioBuffer,
          anchoredImageId: track.anchoredImageId,
          timelineStart: loopCursor,
          timelineEnd: loopCursor + playDur,
          bufferOffset: 0,
          playDuration: playDur,
          volumeGain: vol,
          fadeIn,
          fadeOut,
        });

        if (isLast) break;
        loopCursor += playDur - Math.min(loopCrossfade, playDur * 0.25);
        loopIdx++;
      }
    } else {
      const dur = track.duration;
      const fadeIn = Math.max(microFade, Math.min(config.fadeInSeconds, dur * 0.35));
      const fadeOut = Math.max(microFade, Math.min(config.fadeOutSeconds, dur * 0.35));

      segments.push({
        id: `${track.id}-layer`,
        trackId: track.id,
        trackName: track.name,
        role: track.role,
        audioBuffer: track.audioBuffer,
        anchoredImageId: track.anchoredImageId,
        timelineStart: startBase,
        timelineEnd: startBase + dur,
        bufferOffset: 0,
        playDuration: dur,
        volumeGain: vol,
        fadeIn,
        fadeOut,
      });
    }
  }

  const mainIntervals = mergeIntervals(
    segments
      .filter((s) => s.role === 'main')
      .map((s) => ({ start: s.timelineStart, end: s.timelineEnd }))
  );

  return {
    segments,
    duckingIntervals: config.duckingEnabled ? mainIntervals : [],
    totalDuration,
  };
}

function getEnvelopeGainAtTime(
  localTime: number,
  playDuration: number,
  fadeIn: number,
  fadeOut: number,
  baseVolume: number
): number {
  if (localTime < 0 || localTime > playDuration) return 0;
  let factor = 1;
  if (fadeIn > 0 && localTime < fadeIn) {
    factor = Math.min(factor, localTime / fadeIn);
  }
  const timeToEnd = playDuration - localTime;
  if (fadeOut > 0 && timeToEnd < fadeOut) {
    factor = Math.min(factor, Math.max(0, timeToEnd / fadeOut));
  }
  return baseVolume * factor;
}

export interface ScheduledMixHandle {
  stop: () => void;
  audioCtxStartTime: number;
}

/**
 * Schedules all segments + fade envelopes + background ducking bus onto a Web Audio API AudioContext
 * starting at `seekOffset` seconds on the project timeline.
 */
export function scheduleAudioMix(
  audioCtx: AudioContext,
  destination: AudioNode,
  plan: AudioMixPlan,
  duckingAmountPercent: number,
  seekOffset = 0
): ScheduledMixHandle {
  const ctxNow = audioCtx.currentTime;
  const startLead = 0.03; // 30ms lookahead prevents startup clicks
  const baseCtxTime = ctxNow + startLead;

  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(1, ctxNow);
  masterGain.connect(destination);

  // Separate bus for background tracks so auto-ducking smoothly attenuates background under main speech
  const backgroundDuckBus = audioCtx.createGain();
  const duckedLevel = Math.max(0.1, 1 - Math.min(85, Math.max(0, duckingAmountPercent)) / 100);

  const isInsideDuckAtSeek = plan.duckingIntervals.some(
    (iv) => seekOffset >= iv.start && seekOffset <= iv.end
  );
  backgroundDuckBus.gain.setValueAtTime(
    isInsideDuckAtSeek ? duckedLevel : 1,
    ctxNow
  );

  const rampDown = 0.32;
  const rampUp = 0.48;
  for (const iv of plan.duckingIntervals) {
    if (iv.end <= seekOffset) continue;

    if (iv.start > seekOffset) {
      const rampStartTimeline = Math.max(seekOffset, iv.start - rampDown);
      const tDownStart = baseCtxTime + (rampStartTimeline - seekOffset);
      const tDownEnd = baseCtxTime + (iv.start - seekOffset);
      backgroundDuckBus.gain.setValueAtTime(1, tDownStart);
      backgroundDuckBus.gain.linearRampToValueAtTime(duckedLevel, tDownEnd);
    }

    const tUpStart = baseCtxTime + (iv.end - seekOffset);
    const tUpEnd = tUpStart + rampUp;
    backgroundDuckBus.gain.setValueAtTime(duckedLevel, tUpStart);
    backgroundDuckBus.gain.linearRampToValueAtTime(1, tUpEnd);
  }
  backgroundDuckBus.connect(masterGain);

  const sources: AudioBufferSourceNode[] = [];

  for (const seg of plan.segments) {
    if (seg.timelineEnd <= seekOffset + 0.01) continue;

    const alreadyStarted = seekOffset > seg.timelineStart;
    const localStartOffset = alreadyStarted ? seekOffset - seg.timelineStart : 0;
    const remainingPlay = seg.playDuration - localStartOffset;
    if (remainingPlay <= 0.02) continue;

    const whenToStart = alreadyStarted
      ? baseCtxTime
      : baseCtxTime + (seg.timelineStart - seekOffset);

    const src = audioCtx.createBufferSource();
    src.buffer = seg.audioBuffer;

    const segGain = audioCtx.createGain();
    const initialGain = alreadyStarted
      ? getEnvelopeGainAtTime(
          localStartOffset,
          seg.playDuration,
          seg.fadeIn,
          seg.fadeOut,
          seg.volumeGain
        )
      : 0;

    segGain.gain.setValueAtTime(initialGain, whenToStart);

    // Fade-in ramp
    if (!alreadyStarted && seg.fadeIn > 0) {
      segGain.gain.linearRampToValueAtTime(
        seg.volumeGain,
        whenToStart + seg.fadeIn
      );
    } else if (alreadyStarted && localStartOffset < seg.fadeIn) {
      segGain.gain.linearRampToValueAtTime(
        seg.volumeGain,
        whenToStart + (seg.fadeIn - localStartOffset)
      );
    }

    // Fade-out ramp
    const fadeOutLocalStart = Math.max(0, seg.playDuration - seg.fadeOut);
    if (seg.fadeOut > 0) {
      if (localStartOffset < fadeOutLocalStart) {
        const ctxFadeOutStart = whenToStart + (fadeOutLocalStart - localStartOffset);
        segGain.gain.setValueAtTime(seg.volumeGain, ctxFadeOutStart);
        segGain.gain.linearRampToValueAtTime(
          0,
          ctxFadeOutStart + seg.fadeOut
        );
      } else {
        segGain.gain.linearRampToValueAtTime(0, whenToStart + remainingPlay);
      }
    }

    src.connect(segGain);
    segGain.connect(seg.role === 'background' ? backgroundDuckBus : masterGain);

    const bufferStart = seg.bufferOffset + localStartOffset;
    src.start(whenToStart, bufferStart, remainingPlay);
    sources.push(src);
  }

  return {
    audioCtxStartTime: baseCtxTime,
    stop: () => {
      for (const src of sources) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Ignore already stopped source
        }
      }
      try {
        masterGain.disconnect();
      } catch {
        // Ignore disconnect
      }
    },
  };
}

/**
 * Returns active track names at a given project timestamp for UI indicators.
 */
export function getActiveTracksAtTime(
  plan: AudioMixPlan,
  time: number
): ScheduledAudioSegment[] {
  return plan.segments.filter(
    (s) => time >= s.timelineStart && time <= s.timelineEnd
  );
}

export interface VideoCueSpan {
  imageIndex: number;
  start: number;
  end: number;
}

/**
 * Schedules decoded original audio of unmuted video backgrounds (looping seamlessly
 * across each video's cue span) into the given AudioContext destination.
 */
export function scheduleVideoOriginalAudio(
  audioCtx: AudioContext,
  destination: AudioNode,
  mediaItems: UploadedImageItem[],
  cues: VideoCueSpan[],
  audioCtxStartTime: number,
  seekOffset = 0
): () => void {
  const sources: AudioBufferSourceNode[] = [];
  const gains: GainNode[] = [];
  const microFade = 0.035;

  for (const cue of cues) {
    const item = mediaItems[cue.imageIndex];
    if (
      !item ||
      item.mediaType !== 'video' ||
      item.videoMuted ||
      item.videoVolume <= 0 ||
      !item.videoAudioBuffer
    ) {
      continue;
    }

    if (cue.end <= seekOffset + 0.01) continue;

    const alreadyStarted = seekOffset > cue.start;
    const effectiveStart = Math.max(cue.start, seekOffset);
    const playDuration = cue.end - effectiveStart;
    if (playDuration <= 0.02) continue;

    const whenToStart = audioCtxStartTime + Math.max(0, effectiveStart - seekOffset);
    const videoDur = Math.max(0.1, item.videoAudioBuffer.duration);
    const localCueTime = Math.max(0, effectiveStart - cue.start);
    const bufferOffset = localCueTime % videoDur;

    const src = audioCtx.createBufferSource();
    src.buffer = item.videoAudioBuffer;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = videoDur;

    const vol = Math.max(0, Math.min(1, item.videoVolume / 100));
    const gainNode = audioCtx.createGain();
    const fadeDur = Math.min(microFade, playDuration * 0.25);

    gainNode.gain.setValueAtTime(alreadyStarted ? vol : 0, whenToStart);
    if (!alreadyStarted) {
      gainNode.gain.linearRampToValueAtTime(vol, whenToStart + fadeDur);
    }

    if (playDuration > fadeDur * 2) {
      gainNode.gain.setValueAtTime(vol, whenToStart + playDuration - fadeDur);
    }
    gainNode.gain.linearRampToValueAtTime(0, whenToStart + playDuration);

    src.connect(gainNode);
    gainNode.connect(destination);

    src.start(whenToStart, bufferOffset, playDuration);
    sources.push(src);
    gains.push(gainNode);
  }

  return () => {
    for (const src of sources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    for (const g of gains) {
      try {
        g.disconnect();
      } catch {
        // Ignore disconnect
      }
    }
  };
}
