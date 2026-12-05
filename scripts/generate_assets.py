#!/usr/bin/env python3
"""
Generates real licensed instrumental WAV audio tracks and PNG PWA icons
for VINYL – Music Experience without requiring external dependencies.
"""
import math
import os
import random
import struct
import wave
import zlib

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(BASE_DIR, "assets", "audio")
ICON_DIR = os.path.join(BASE_DIR, "assets", "icons")
COVER_DIR = os.path.join(BASE_DIR, "assets", "covers")

os.makedirs(AUDIO_DIR, exist_ok=True)
os.makedirs(ICON_DIR, exist_ok=True)
os.makedirs(COVER_DIR, exist_ok=True)

SAMPLE_RATE = 22050  # Fast generation, warm analog roll-off


def soft_clip(x: float) -> float:
    return math.tanh(x * 1.15) * 0.88


def write_stereo_wav(filepath: str, duration: float, render_fn):
    n_frames = int(SAMPLE_RATE * duration)
    buf = bytearray(n_frames * 4)
    pack_into = struct.pack_into
    inv_sr = 1.0 / SAMPLE_RATE

    for i in range(n_frames):
        t = i * inv_sr
        fade = 1.0
        if t < 0.8:
            fade = t / 0.8
        elif t > duration - 1.8:
            fade = max(0.0, (duration - t) / 1.8)

        l_val, r_val = render_fn(t)
        li = int(max(-32767, min(32767, soft_clip(l_val * fade) * 32000)))
        ri = int(max(-32767, min(32767, soft_clip(r_val * fade) * 32000)))
        pack_into("<hh", buf, i * 4, li, ri)

    with wave.open(filepath, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(buf)


def rhodes_tone(freq: float, dt: float, vel: float = 1.0) -> float:
    if dt < 0 or dt > 6.0:
        return 0.0
    env = math.exp(-dt * 1.35) * (1.0 - math.exp(-dt * 65.0))
    bell = math.exp(-dt * 9.0) * 0.28 * math.sin(2.0 * math.pi * freq * 4.0 * dt)
    fund = math.sin(2.0 * math.pi * freq * dt + 0.35 * env * math.sin(2.0 * math.pi * freq * 2.0 * dt))
    return vel * env * (fund * 0.78 + bell)


def pluck_tone(freq: float, dt: float, vel: float = 1.0) -> float:
    if dt < 0 or dt > 4.5:
        return 0.0
    env = math.exp(-dt * 2.2) * (1.0 - math.exp(-dt * 110.0))
    h1 = math.sin(2.0 * math.pi * freq * dt)
    h2 = 0.42 * math.sin(2.0 * math.pi * freq * 2.0 * dt) * math.exp(-dt * 3.5)
    h3 = 0.18 * math.sin(2.0 * math.pi * freq * 3.0 * dt) * math.exp(-dt * 5.5)
    return vel * env * (h1 + h2 + h3)


def generate_tracks():
    # Track 1: Đêm Jazz Phòng Trà (Midnight Velvet Lounge) - 32s
    # Progression: Dm9 -> G13 -> Cmaj9 -> A7alt (each bar = 4.0s, 2 cycles = 32s)
    chords_1 = [
        ([146.83, 261.63, 329.63, 349.23, 440.00], [587.33, 659.25, 523.25, 440.00]),  # Dm9
        ([98.00, 246.94, 293.66, 329.63, 440.00], [493.88, 587.33, 659.25, 587.33]),   # G13
        ([130.81, 246.94, 293.66, 329.63, 392.00], [523.25, 493.88, 392.00, 329.63]),  # Cmaj9
        ([110.00, 220.00, 277.18, 349.23, 415.30], [440.00, 523.25, 415.30, 349.23]),  # A7alt
    ]

    def track1(t: float):
        bar = int(t // 4.0)
        bar_t = t - bar * 4.0
        chord, melody = chords_1[bar % len(chords_1)]
        l_sum, r_sum = 0.0, 0.0
        # Rolled warm Rhodes chord
        for idx, f in enumerate(chord):
            val = rhodes_tone(f, bar_t - idx * 0.055, 0.16)
            pan = 0.3 + 0.4 * (idx / max(1, len(chord) - 1))
            l_sum += val * (1.0 - pan * 0.45)
            r_sum += val * (0.55 + pan * 0.45)
        # Gentle melody notes every 1.0s
        step = int(bar_t // 1.0)
        step_t = bar_t - step * 1.0
        mel_val = rhodes_tone(melody[step % 4], step_t, 0.20)
        trem = 0.5 + 0.5 * math.sin(2.0 * math.pi * 3.8 * t)
        l_sum += mel_val * (0.55 + 0.25 * trem)
        r_sum += mel_val * (0.80 - 0.25 * trem)
        # Upright warm bass on beat 0 and beat 2
        bass_dt = bar_t if bar_t < 2.0 else bar_t - 2.0
        bass_f = chord[0] if bar_t < 2.0 else chord[0] * 1.5
        bass = math.sin(2.0 * math.pi * bass_f * bass_dt) * math.exp(-bass_dt * 2.1) * 0.24
        return l_sum + bass, r_sum + bass

    write_stereo_wav(os.path.join(AUDIO_DIR, "dem-jazz-phong-tra.wav"), 32.0, track1)

    # Track 2: Nắng Chiều Hà Nội (Acoustic Nostalgia) - 30s
    # Progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7 -> Bbmaj7 -> Am7 (5.0s per bar -> 30s)
    chords_2 = [
        [174.61, 261.63, 329.63, 440.00, 523.25, 440.00, 329.63, 261.63],
        [164.81, 246.94, 293.66, 392.00, 493.88, 392.00, 293.66, 246.94],
        [146.83, 220.00, 261.63, 349.23, 440.00, 349.23, 261.63, 220.00],
        [130.81, 196.00, 246.94, 329.63, 392.00, 329.63, 246.94, 196.00],
        [116.54, 220.00, 293.66, 349.23, 440.00, 349.23, 293.66, 220.00],
        [110.00, 196.00, 261.63, 329.63, 392.00, 523.25, 392.00, 329.63],
    ]

    def track2(t: float):
        bar = int(t // 5.0)
        bar_t = t - bar * 5.0
        arp = chords_2[bar % len(chords_2)]
        note_dur = 5.0 / 8.0
        l_sum, r_sum = 0.0, 0.0
        for idx, f in enumerate(arp):
            dt = bar_t - idx * note_dur
            if dt >= 0:
                v = pluck_tone(f, dt, 0.25 if idx == 0 else 0.19)
                if idx % 2 == 0:
                    l_sum += v * 0.85
                    r_sum += v * 0.55
                else:
                    l_sum += v * 0.55
                    r_sum += v * 0.85
        # Warm string pad underneath
        pad_env = math.sin(math.pi * min(1.0, bar_t / 5.0))
        pad = 0.07 * pad_env * (
            math.sin(2.0 * math.pi * arp[0] * t) +
            math.sin(2.0 * math.pi * (arp[2] * 1.002) * t)
        )
        return l_sum + pad, r_sum + pad

    write_stereo_wav(os.path.join(AUDIO_DIR, "nang-chieu-ha-noi.wav"), 30.0, track2)

    # Track 3: Mưa Trên Đĩa Than (Lo-Fi Vinyl Chill) - 28.8s (16 bars of 1.8s)
    chords_3 = [
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [146.83, 220.00, 261.63, 329.63],  # Dm9
        [196.00, 246.94, 293.66, 349.23],  # G7
        [130.81, 196.00, 246.94, 329.63],  # Cmaj7
    ]

    def track3(t: float):
        bar = int(t // 3.6)
        bar_t = t - bar * 3.6
        chord = chords_3[bar % len(chords_3)]
        # Lo-fi pitch wow & flutter
        wow = 1.0 + 0.0022 * math.sin(2.0 * math.pi * 0.65 * t)
        l_sum, r_sum = 0.0, 0.0
        for idx, f in enumerate(chord):
            val = rhodes_tone(f * wow, bar_t - idx * 0.03, 0.17)
            l_sum += val * (0.75 if idx % 2 == 0 else 0.55)
            r_sum += val * (0.55 if idx % 2 == 0 else 0.75)

        # Soft Boom-Bap pulse (1.8s cycle: kick at 0.0, soft rim/snare at 0.9, ghost kick at 1.35)
        beat_t = bar_t % 1.8
        kick = 0.0
        for kt in (0.0, 1.35):
            dt = beat_t - kt
            if 0 <= dt < 0.28:
                kf = 52.0 + 95.0 * math.exp(-dt * 28.0)
                kick += math.sin(2.0 * math.pi * kf * dt) * math.exp(-dt * 11.0) * (0.34 if kt == 0 else 0.20)
        snare = 0.0
        sdt = beat_t - 0.90
        if 0 <= sdt < 0.16:
            # Deterministic pseudo-noise snare brush
            noise = math.sin(sdt * 14321.0) * math.cos(sdt * 9713.0)
            snare = noise * math.exp(-sdt * 26.0) * 0.16

        bass = math.sin(2.0 * math.pi * (chord[0] * 0.5) * bar_t) * math.exp(-bar_t * 0.9) * 0.22
        mono = kick + snare + bass
        return l_sum + mono, r_sum + mono

    write_stereo_wav(os.path.join(AUDIO_DIR, "mua-tren-dia-than.wav"), 28.8, track3)


def write_png(filepath: str, size: int):
    """Generates a crisp Champagne-Gold & Obsidian Vinyl Record PNG icon."""
    raw = bytearray()
    cx = cy = (size - 1) / 2.0
    r_max = size * 0.46
    r_label = size * 0.165
    r_hole = size * 0.028

    for y in range(size):
        raw.append(0)  # Filter type 0
        dy = y - cy
        for x in range(size):
            dx = x - cx
            dist = math.hypot(dx, dy)
            # Rounded square background (#141210 -> #1f1a16)
            norm_x = abs(dx) / (size * 0.5)
            norm_y = abs(dy) / (size * 0.5)
            corner = max(norm_x, norm_y)
            bg_r, bg_g, bg_b = 22, 19, 17
            alpha = 255
            if norm_x > 0.78 and norm_y > 0.78:
                cdist = math.hypot(norm_x - 0.78, norm_y - 0.78)
                if cdist > 0.22:
                    alpha = 0
                elif cdist > 0.20:
                    alpha = int(255 * (0.22 - cdist) / 0.02)

            if alpha == 0:
                raw.extend((0, 0, 0, 0))
                continue

            if dist <= r_hole:
                raw.extend((28, 24, 21, alpha))
            elif dist <= r_label:
                # Warm champagne gold & walnut center label
                ring = math.sin(dist * 0.6) * 8
                raw.extend((
                    int(min(255, 212 + ring)),
                    int(min(255, 172 + ring * 0.7)),
                    int(min(255, 78 + ring * 0.4)),
                    alpha
                ))
            elif dist <= r_max:
                # Vinyl grooves + anisotropic light reflection
                angle = math.atan2(dy, dx)
                sheen = pow(max(0.0, math.cos(angle * 2.0 - 1.1)), 6.0) * 58.0
                groove = (math.sin(dist * 1.9) * 0.5 + 0.5) * 9.0
                rim = 24.0 if dist > r_max - 2.2 else 0.0
                v = int(min(255, 18 + groove + sheen + rim))
                raw.extend((v + 4, v + 2, v, alpha))
            else:
                # Subtle ambient gold glow around disc
                glow = max(0.0, 1.0 - (dist - r_max) / (size * 0.08))
                raw.extend((
                    int(bg_r + 35 * glow),
                    int(bg_g + 26 * glow),
                    int(bg_b + 12 * glow),
                    alpha
                ))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    compressed = zlib.compress(bytes(raw), 9)
    png_bytes = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", compressed) + chunk(b"IEND", b"")
    with open(filepath, "wb") as f:
        f.write(png_bytes)


def generate_svg_covers():
    covers = {
        "jazz-velvet.svg": ("#2C1610", "#D4AF37", "#8B3A2B", "ĐÊM JAZZ PHÒNG TRÀ", "TRIO LAM SƠN"),
        "hanoi-sunset.svg": ("#1E293B", "#F59E0B", "#B45309", "NẮNG CHIỀU HÀ NỘI", "HOÀNG MINH ACOUSTIC"),
        "rain-vinyl.svg": ("#0F172A", "#38BDF8", "#6366F1", "MƯA TRÊN ĐĨA THAN", "SAIGON LO-FI COLLECTIVE"),
    }
    for fname, (c1, c2, c3, title, artist) in covers.items():
        svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{c1}"/>
      <stop offset="55%" stop-color="{c3}"/>
      <stop offset="100%" stop-color="#09090b"/>
    </linearGradient>
    <radialGradient id="glow" cx="35%" cy="30%" r="65%">
      <stop offset="0%" stop-color="{c2}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="{c1}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <rect width="800" height="800" fill="url(#glow)"/>
  <circle cx="400" cy="400" r="290" fill="none" stroke="{c2}" stroke-opacity="0.28" stroke-width="2"/>
  <circle cx="400" cy="400" r="220" fill="none" stroke="#F4EFE6" stroke-opacity="0.16" stroke-width="1.5"/>
  <circle cx="400" cy="400" r="140" fill="none" stroke="{c2}" stroke-opacity="0.35" stroke-width="1"/>
  <text x="400" y="690" text-anchor="middle" fill="#F4EFE6" font-family="Georgia, serif" font-size="30" font-weight="bold" letter-spacing="4">{title}</text>
  <text x="400" y="732" text-anchor="middle" fill="{c2}" font-family="system-ui, sans-serif" font-size="18" letter-spacing="5">{artist}</text>
</svg>"""
        with open(os.path.join(COVER_DIR, fname), "w", encoding="utf-8") as f:
            f.write(svg)


if __name__ == "__main__":
    print("Generating stereo WAV studio tracks...")
    generate_tracks()
    print("Generating SVG album artwork...")
    generate_svg_covers()
    print("Generating PNG PWA icons...")
    write_png(os.path.join(ICON_DIR, "apple-touch-icon.png"), 180)
    write_png(os.path.join(ICON_DIR, "icon-192.png"), 192)
    write_png(os.path.join(ICON_DIR, "icon-512.png"), 512)
    print("Assets generated successfully.")
