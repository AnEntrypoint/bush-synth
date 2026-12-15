const v = (name, weight, patch, gain = 1) => ({ name, weight, gain, patch });

export const PALETTE = {
  parts: {
    acid: [
      v("wood-knock", 1.2, { osc1_wave: 4, osc2_mix: 0, osc1_index: 0, pitch_env: 7, pitch_time: 0.02, d: 0.07, r: 0.03, fd: 0.05, fs: 0, fr: 0.05, envmod: 0.5, keytrack: 0.2, post_lpf: 900, hpf: 120, delay_wet: 0, lfo1_pitch: 0 }, 0.89),
      v("rubber-squelch", 1.2, { osc1_wave: 2, osc2_mix: 0, osc1_index: 0, d: 0.14, r: 0.04, fd: 0.09, fs: 0, fr: 0.1, envmod: 1.4, keytrack: 0.3, post_lpf: 1500, hpf: 160, delay_wet: 0.05, lfo1_pitch: 0 }, 0.57),
      v("round-saw", 1, { osc1_wave: 1, osc2_wave: 2, osc2_mix: 0.25, osc2_semi: -12, osc1_index: 0, osc2_index: 0, d: 0.3, fd: 0.22, post_lpf: 2400, hpf: 200, delay_wet: 0.14 }, 0.5),
      v("pluck-blip", 1, { osc1_wave: 8, osc2_mix: 0, pluck_damp: 0.6, pluck_bright: 0.4, d: 0.1, r: 0.04, fd: 0.08, fs: 0, fr: 0.1, envmod: 0.8, post_lpf: 3200, hpf: 550, delay_wet: 0 }, 2.66),
      v("glass-tick", 0.8, { osc1_wave: 6, osc2_mix: 0, osc1_ratio: 3.5, osc1_index: 2.2, fm_decay: 0.04, fm_fb: 0, filter_mode: 3, keytrack: 0.9, envmod: 0, d: 0.09, r: 0.05, fd: 0.05, fs: 0, post_lpf: 7000, hpf: 900, delay_wet: 0.1, lfo1_pitch: 0 }, 0.36),
      v("tin-ring", 0.5, { osc1_wave: 6, osc2_mix: 0.2, osc1_ratio: 2.76, osc1_index: 3, fm_decay: 0.5, fm_fb: 0.3, filter_mode: 4, keytrack: 0.8, envmod: 1.2, d: 0.7, r: 0.3, fd: 0.6, fs: 0.5, post_lpf: 8000, hpf: 500, delay_wet: 0.22 }, 0.31),
    ],
    screech: [
      v("skin-thud", 1.1, { osc1_wave: 4, pitch_env: 5, pitch_time: 0.03, filter_mode: 1, envmod: 0.6, a: 0.002, d: 0.09, r: 0.04, fa: 0.002, fd: 0.07, post_lpf: 1000, hpf: 150, lfo2_cutoff: 0, phaser: 0, post_drive: 0, delay_wet: 0 }, 1.58),
      v("reed-hollow", 1.2, { osc1_wave: 2, filter_mode: 4, envmod: 0.8, a: 0.012, d: 0.18, r: 0.08, fd: 0.16, post_lpf: 1400, hpf: 200, lfo2_cutoff: 0.2, phaser: 0, post_drive: 0, delay_wet: 0.04 }, 1.8),
      v("rubber-yelp", 1, { osc1_wave: 3, pw: 0.25, filter_mode: 1, envmod: 2.2, a: 0.006, d: 0.16, r: 0.06, fd: 0.12, post_lpf: 2200, hpf: 220, lfo2_cutoff: 0.3, phaser: 0, post_drive: 0, delay_wet: 0.06 }, 1.36),
      v("round-whistle", 1, { osc1_wave: 5, osc2_wave: 4, osc2_mix: 0.3, osc2_semi: 12, filter_mode: 2, envmod: 1, a: 0.03, d: 0.4, s: 0.3, r: 0.2, fd: 0.35, fs: 0.3, post_lpf: 3000, hpf: 300, lfo2_cutoff: 0.15, post_drive: 0, delay_wet: 0.12 }, 0.85),
      v("glass-chirp", 0.8, { fshift_hz: 35, osc1_wave: 6, osc1_ratio: 2, osc1_index: 1.2, fm_decay: 0.05, filter_mode: 3, envmod: 0, a: 0.001, d: 0.08, r: 0.05, fa: 0.001, fd: 0.06, post_lpf: 9000, hpf: 1200, lfo2_cutoff: 0, phaser: 0, post_drive: 0, delay_wet: 0.1 }, 1.09),
      v("wire-ring", 0.5, { fshift_hz: 3, osc1_wave: 6, osc1_ratio: 3.5, osc1_index: 2.8, fm_decay: 0.6, fm_fb: 0.2, filter_mode: 4, keytrack: 0.8, envmod: 1.8, a: 0.004, d: 0.6, s: 0.2, r: 0.3, fd: 0.5, fs: 0.3, post_lpf: 8000, hpf: 500, lfo2_cutoff: 0.4, post_drive: 0, delay_wet: 0.16 }, 0.94),
    ],

    bubble: [
      v("swamp-gloop", 1.2, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.002, s: 0, fs: 0, osc1_wave: 5, pitch_env: -12, pitch_time: 0.09, d: 0.12, r: 0.05, filter_mode: 1, keytrack: 1, envmod: 0.6, fd: 0.1, post_lpf: 1700, hpf: 250, lfo2_rate: 11, lfo2_pitch: 35, phaser: 0, delay_wet: 0.1, reverb_wet: 0 }, 0.5),
      v("fizz-rise", 1.1, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.002, s: 0, fs: 0, osc1_wave: 4, pitch_env: -7, pitch_time: 0.045, d: 0.06, r: 0.03, filter_mode: 2, keytrack: 1, envmod: 0.5, fd: 0.05, post_lpf: 3800, hpf: 600, lfo2_rate: 17, lfo2_pitch: 25, phaser: 0, delay_wet: 0.14, reverb_wet: 0 }, 0.47),
      v("deep-burble", 1, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.008, s: 0, fs: 0, osc1_wave: 5, pitch_env: -10, pitch_time: 0.14, d: 0.18, r: 0.07, filter_mode: 1, keytrack: 1, envmod: 0, fd: 0.16, post_lpf: 2200, hpf: 140, lfo2_rate: 12, lfo2_pitch: 30, phaser: 0, delay_wet: 0.08, reverb_wet: 0 }, 0.29),
      v("round-plop", 1, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.002, s: 0, fs: 0, osc1_wave: 5, osc2_wave: 5, osc2_mix: 0.15, osc2_semi: 12, pitch_env: -9, pitch_time: 0.06, d: 0.08, r: 0.04, filter_mode: 2, keytrack: 1, envmod: 0.5, fd: 0.07, post_lpf: 2400, hpf: 350, lfo2_rate: 13, lfo2_pitch: 30, phaser: 0, delay_wet: 0.12, reverb_wet: 0 }, 0.29),
      v("glass-bubble", 0.8, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.002, s: 0, fs: 0, osc1_wave: 5, pitch_env: -12, pitch_time: 0.06, d: 0.07, r: 0.04, filter_mode: 2, keytrack: 1, envmod: 0.3, fd: 0.06, post_lpf: 4500, hpf: 400, lfo2_rate: 15, lfo2_pitch: 30, phaser: 0, delay_wet: 0.2, reverb_wet: 0 }, 0.34),
      v("lava-bloop", 0.6, { osc1_index: 0, fm_fb: 0, fshift_hz: 0, osc2_mix: 0, lfo2_shape: 0, lfo2_depth: 1, lfo2_cutoff: 0, lfo2_amp: 0, lfo2_pan: 0, lfo1_pitch: 0, a: 0.002, s: 0, fs: 0, osc1_wave: 4, pitch_env: -14, pitch_time: 0.11, d: 0.15, r: 0.06, filter_mode: 4, keytrack: 1, envmod: 0.4, fd: 0.12, post_lpf: 1500, hpf: 220, lfo2_rate: 12, lfo2_pitch: 35, phaser: 0, delay_wet: 0.1, reverb_wet: 0 }, 0.5),
    ],
    zapfx: [
      v("twig-snap", 1.2, { osc1_wave: 4, osc1_index: 0, noise: 0.3, pitch_env: 8, pitch_time: 0.01, d: 0.04, r: 0.02, fd: 0.03, formant: 0, vowel_env: 0, post_lpf: 1600, hpf: 250, delay_wet: 0.05, reverb_wet: 0, width: 1 }, 5.51),
      v("hollow-tock", 1.2, { osc1_wave: 2, osc1_index: 0, pitch_env: 3, pitch_time: 0.02, d: 0.08, r: 0.03, fd: 0.06, formant: 0.5, vowel: 1, vowel_env: 0.3, post_lpf: 1200, hpf: 180, delay_wet: 0.08, reverb_wet: 0.06 }, 2.21),
      v("rubber-blurt", 1, { osc1_wave: 3, pw: 0.3, osc1_index: 0, filter_mode: 1, envmod: 1.6, pitch_env: 4, pitch_time: 0.04, d: 0.12, r: 0.04, fd: 0.09, formant: 0.6, vowel: 0.8, post_lpf: 2000, hpf: 220, delay_wet: 0.12, reverb_wet: 0.08 }, 0.72),
      v("round-zap", 1, { osc1_wave: 5, osc1_index: 0, pitch_env: 12, pitch_time: 0.06, d: 0.2, r: 0.06, fd: 0.15, formant: 0, vowel_env: 0, filter_mode: 2, post_lpf: 3000, hpf: 300, delay_wet: 0.2, reverb_wet: 0.15 }, 0.93),
      v("glass-ping", 0.8, { osc1_wave: 6, osc1_ratio: 5.1, osc1_index: 1.5, fm_decay: 0.03, pitch_env: 1, d: 0.1, r: 0.05, fd: 0.06, formant: 0, vowel_env: 0, filter_mode: 3, post_lpf: 10000, hpf: 1800, delay_wet: 0.25, reverb_wet: 0.15 }, 0.92),
      v("steel-spray", 0.5, { fshift_hz: -60, osc1_wave: 6, osc1_ratio: 3.53, osc1_index: 4.5, fm_decay: 0.4, fm_fb: 0.4, pitch_env: 5, d: 0.5, r: 0.25, fd: 0.4, formant: 0.2, post_lpf: 9000, hpf: 700, delay_wet: 0.35, reverb_wet: 0.3 }, 0.85),
    ],
    sweep: [
      v("leaf-rustle", 1.2, { osc2_mix: 0.2, osc1_index: 0, a: 0.08, d: 0.3, s: 0, r: 0.15, envmod: 1.2, post_lpf: 1200, hpf: 200, lfo1_amp: 0.5, lfo1_rate: 0.6, delay_wet: 0.05, reverb_wet: 0.1, width: 1 }, 2.17),
      v("breath-hollow", 1.1, { osc2_mix: 0.3, formant: 0.5, vowel: 1.5, vowel_env: 0.3, a: 0.25, d: 0.7, s: 0.05, r: 0.4, envmod: 2, post_lpf: 1800, hpf: 250, delay_wet: 0.12, reverb_wet: 0.2 }, 1.51),
      v("round-swell", 1, { osc1_wave: 1, osc2_wave: 1, osc2_mix: 0.5, osc2_semi: 0, osc2_cents: 9, osc1_index: 0, filter_mode: 2, envmod: 2.4, a: 0.5, r: 1.5, post_lpf: 2600, hpf: 200, delay_wet: 0.2, reverb_wet: 0.35 }, 1.02),
      v("tape-wash", 1, { tape: 0.4, phaser: 0.3, phaser_rate: 0.12, a: 0.4, r: 2, post_lpf: 3500, hpf: 300, delay_wet: 0.3, reverb_wet: 0.45 }, 1.02),
      v("glass-air", 0.8, { filter_mode: 3, envmod: 1, a: 0.6, d: 1, s: 0.3, r: 1.2, post_lpf: 11000, hpf: 2500, delay_wet: 0.25, reverb_wet: 0.5 }, 1.39),
      v("metal-shimmer", 0.5, { osc1_wave: 6, osc2_wave: 6, osc1_ratio: 1.414, osc1_index: 4, osc2_ratio: 3.53, osc2_index: 2, fm_env: 0.5, fm_fb: 0.5, a: 0.5, r: 3, post_lpf: 9000, hpf: 1200, phaser: 0.25, delay_wet: 0.3, reverb_wet: 0.5 }, 1.21),
    ],
    midbass: [
      v("log-thump", 1.2, { osc1_wave: 4, osc2_mix: 0, osc1_index: 0, sub: 0.4, pitch_env: 3, pitch_time: 0.02, envmod: 1, d: 0.07, r: 0.03, fd: 0.06, formant: 0, vowel_env: 0, chorus: 0, tape: 0, post_lpf: 600, hpf: 90 }, 1.47),
      v("skin-tom", 1.1, { osc1_wave: 5, osc2_mix: 0, osc1_index: 0, sub: 0.2, pitch_env: 6, pitch_time: 0.03, envmod: 0.8, d: 0.1, r: 0.04, fd: 0.08, formant: 0, vowel_env: 0, chorus: 0, post_lpf: 800, hpf: 100 }, 1.34),
      v("round-stab", 1, { osc1_index: 0, osc2_mix: 0.3, envmod: 2, d: 0.13, r: 0.1, fd: 0.11, formant: 0.2, chorus: 0.15, post_lpf: 1600, hpf: 140 }, 1.28),
      v("rubber-growl", 1, { osc1_wave: 2, osc2_mix: 0.2, osc1_index: 0, envmod: 3, d: 0.14, r: 0.05, fd: 0.14, formant: 0.5, vowel: 0.6, vowel_env: 0.8, chorus: 0, post_lpf: 1400, hpf: 130 }, 0.96),
      v("pluck-string", 0.9, { osc1_wave: 8, osc2_mix: 0, pluck_damp: 0.3, pluck_bright: 0.9, sub: 0.3, envmod: 2.5, d: 0.45, s: 0.3, r: 0.3, fd: 0.2, formant: 0, vowel_env: 0, chorus: 0.1, post_lpf: 4000, hpf: 380 }, 6.72),
      v("tin-stab", 0.5, { osc1_wave: 6, osc2_mix: 0, osc1_ratio: 3, osc1_index: 2.4, fm_decay: 0.08, sub: 0.15, filter_mode: 2, keytrack: 0.7, envmod: 3, d: 0.2, r: 0.18, fd: 0.14, formant: 0, vowel_env: 0, chorus: 0, post_lpf: 4500, hpf: 200 }, 0.44),
    ],
  },
  bass: [
    v("wood-thump", 1.1, { osc1_index: 0.3, fm_decay: 0.05, envmod: 1.2, fd: 0.04, d: 0.045, s: 0, r: 0.02, sub: 0.6 }, 2.57),
    v("sine-sub", 1, { osc1_index: 0, fm_env: 0, envmod: 0.3, fd: 0.08, d: 0.25, s: 0.8, r: 0.12, sub: 0.9 }, 0.91),
    v("round-fm", 1.2, { osc1_index: 1, fm_decay: 0.16, envmod: 2.5, fd: 0.07, d: 0.2, s: 0.6, r: 0.05, sub: 0.4 }, 1.0),
    v("rubber-roll", 1, { osc1_index: 0.7, fm_decay: 0.12, envmod: 3.4, fd: 0.1, reso: 0.28, d: 0.16, s: 0.45, r: 0.05, sub: 0.35 }, 0.93),
    v("hollow-square", 0.8, { osc1_wave: 2, osc1_index: 0, envmod: 2, fd: 0.08, reso: 0.15, d: 0.14, s: 0.4, r: 0.04, sub: 0.45 }, 1.41),
    v("glass-knock", 0.6, { osc1_ratio: 3, osc1_index: 2.2, fm_decay: 0.07, envmod: 5, fd: 0.09, keytrack: 0.6, reso: 0.3, d: 0.12, s: 0.3, r: 0.04, sub: 0.2 }, 1.01),
  ],
  kick: [
    v("skin-thud", 1.1, { decay: 0.1, pitch_env: 2, pitch_time: 0.02, click: 0, tone: 0, knock: 0.15, env_shape: 2.2, body_sat: 0.3, click_hz: 1800, click_ms: 2 }, 1.0),
    v("wood-punch", 1.2, { decay: 0.085, pitch_env: 9, pitch_time: 0.008, click: 0.3, tone: 0.4, knock: 0.9, env_shape: 3.2, body_sat: 1.4, click_hz: 3200, click_ms: 1.2 }, 1.0),
    v("round-deep", 1, { decay: 0.19, pitch_env: 7, pitch_time: 0.016, click: 0.25, tone: 0.35, knock: 0.5, env_shape: 2.6, body_sat: 1.6, click_hz: 2800, click_ms: 1.5 }, 1.0),
    v("tight-click", 1, { decay: 0.11, pitch_env: 10, pitch_time: 0.01, click: 0.3, tone: 0.7, knock: 0.7, env_shape: 3, body_sat: 1.8, click_hz: 6000, click_ms: 0.8 }, 1.0),
    v("glass-tap", 0.6, { decay: 0.1, pitch_env: 16, pitch_time: 0.022, click: 0.5, tone: 1, knock: 1.5, env_shape: 3.2, body_sat: 3, click_hz: 7000, click_ms: 3.5 }, 1.0),
  ],
  tops: [
    v("dry-seed", 1.2, { hat: { tone: 0, decay: 0.014 }, shaker: { tone: 0, decay: 0.05 }, ride: { tone: 0, decay: 0.3 }, clap: { tone: 0, decay: 0.06 }, rim: { tone: 0, decay: 0.012, tune: 900 } }, { hat: 1.09, shaker: 1.0, ride: 1.03, clap: 1.0, rim: 1.0 }),
    v("soft-skin", 1.1, { hat: { tone: 0.3, decay: 0.022 }, shaker: { tone: 0.35, decay: 0.08 }, ride: { tone: 0.35, decay: 0.45 }, clap: { tone: 0.35, decay: 0.09 }, rim: { tone: 0.4, decay: 0.016, tune: 1300 } }, { hat: 1.01, shaker: 1.0, ride: 1.0, clap: 1.0, rim: 1.0 }),
    v("round-box", 1, { hat: { tone: 0.55, decay: 0.03 }, shaker: { tone: 0.6, decay: 0.11 }, ride: { tone: 0.6, decay: 0.7 }, clap: { tone: 0.5, decay: 0.11 }, rim: { tone: 0.65, decay: 0.02, tune: 1700 } }, { hat: 1.0, shaker: 1.0, ride: 1.0, clap: 1.0, rim: 1.0 }),
    v("glass-air", 0.8, { hat: { tone: 0.8, decay: 0.02 }, shaker: { tone: 0.85, decay: 0.07 }, ride: { tone: 0.85, decay: 0.5 }, clap: { tone: 0.75, decay: 0.07 }, rim: { tone: 0.9, decay: 0.014, tune: 2400 } }, { hat: 1.03, shaker: 1.0, ride: 1.04, clap: 1.0, rim: 1.0 }, 0.45),
    v("tin-ring", 0.5, { hat: { tone: 1, decay: 0.05 }, shaker: { tone: 1, decay: 0.16 }, ride: { tone: 1, decay: 1.1 }, clap: { tone: 1, decay: 0.18 }, rim: { tone: 1, decay: 0.035, tune: 3200 } }, { hat: 1.0, shaker: 1.0, ride: 1.0, clap: 1.0, rim: 1.0 }, 0.45),
  ],
};
