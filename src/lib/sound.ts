export type SoundMode = 'voice' | 'sfx' | 'mute';

const SOUND_MODE_KEY = 'ba_scanner_sound_mode_v1';
const SOUND_VOLUME_KEY = 'ba_scanner_sound_volume_v1';

// 내장 Web Audio 효과음 + 캐릭터 획득 보이스(로컬 정적 파일 우선 -> SchaleDB 원격 폴백 -> 내장 효과음 폴백) 매니저
class SoundManager {
  private ctx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private mode: SoundMode = 'voice';
  private volume: number = 0.75;
  private initialized = false;

  private ensureSettingsLoaded() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;
    try {
      const savedMode = localStorage.getItem(SOUND_MODE_KEY) as SoundMode | null;
      if (savedMode === 'voice' || savedMode === 'sfx' || savedMode === 'mute') {
        this.mode = savedMode;
      }
      const savedVol = localStorage.getItem(SOUND_VOLUME_KEY);
      if (savedVol !== null) {
        const num = parseFloat(savedVol);
        if (!Number.isNaN(num)) this.volume = Math.max(0, Math.min(1, num));
      }
    } catch {
      // ignore storage errors
    }
  }

  getMode(): SoundMode {
    this.ensureSettingsLoaded();
    return this.mode;
  }

  setMode(nextMode: SoundMode) {
    this.ensureSettingsLoaded();
    this.mode = nextMode;
    if (nextMode !== 'voice') {
      this.stopVoice();
    }
    try {
      localStorage.setItem(SOUND_MODE_KEY, nextMode);
    } catch {
      // ignore
    }
  }

  getVolume(): number {
    this.ensureSettingsLoaded();
    return this.volume;
  }

  setVolume(vol: number) {
    this.ensureSettingsLoaded();
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.currentAudio) {
      this.currentAudio.volume = this.volume;
    }
    try {
      localStorage.setItem(SOUND_VOLUME_KEY, String(this.volume));
    } catch {
      // ignore
    }
  }

  stopVoice() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  // 화면 넘김 / 감지 시작 알림 (가벼운 틱음)
  playTick() {
    this.ensureSettingsLoaded();
    if (this.mode === 'mute') return;
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.08 * this.volume, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {
      // ignore
    }
  }

  // 기본 캡처 성공 효과음 (블루아카풍 청량한 화음)
  playSuccess() {
    this.ensureSettingsLoaded();
    if (this.mode === 'mute') return;
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      [587.33, 880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        gain.gain.setValueAtTime(0.12 * this.volume, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.26);
      });
    } catch {
      // ignore
    }
  }

  /**
   * 캐릭터 획득 보이스 재생:
   * 1순위: 자체 내장 정적 파일 (/voices/{id}.mp3 — GitHub/Vercel 자체 호스팅, SchaleDB 장애 시에도 100% 작동)
   * 2순위: SchaleDB 원격 R2 CDN 폴백
   * 3순위: 내장 효과음(playSuccess) 폴백
   */
  playCharacterVoice(localVoiceUrl?: string, remoteVoiceUrl?: string, forcePlay = false) {
    this.ensureSettingsLoaded();
    if (!forcePlay && this.mode === 'mute') return;
    if (!forcePlay && this.mode === 'sfx') {
      this.playSuccess();
      return;
    }

    if (!localVoiceUrl && !remoteVoiceUrl) {
      this.playSuccess();
      return;
    }

    if (typeof window === 'undefined') return;

    // 연속 스캔 시 이전 학생 보이스와 겹치지 않도록 즉시 중단
    this.stopVoice();

    const sources = [localVoiceUrl, remoteVoiceUrl].filter((u): u is string => Boolean(u));
    let attemptIdx = 0;

    const tryNext = () => {
      if (attemptIdx >= sources.length) {
        this.playSuccess();
        return;
      }
      const src = sources[attemptIdx++];
      const audio = new Audio(src);
      audio.volume = this.volume;
      this.currentAudio = audio;

      audio.onerror = () => {
        if (this.currentAudio === audio) {
          tryNext();
        }
      };

      audio.play().catch(() => {
        if (this.currentAudio === audio) {
          tryNext();
        }
      });
    };

    tryNext();
  }
}

export const sound = new SoundManager();
