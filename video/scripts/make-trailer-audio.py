# 트레일러 배경음악·효과음 만들기 (외부 음원 없이 직접 합성, 저작권 걱정 없음)
# 실행: python3 scripts/make-trailer-audio.py  →  public/trailer/trailer-audio.wav
# 효과음 시각(초)은 src/Trailer.jsx 장면 시간표와 맞춘다.
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
LENGTH = 58.0
N = int(SR * LENGTH)
rng = np.random.default_rng(7)


def t_of(dur):
    return np.arange(int(SR * dur)) / SR


def add(buf, start, sig, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(N, i + len(sig))
    if j <= i:
        return
    l = np.cos((pan + 1) * np.pi / 4)
    r = np.sin((pan + 1) * np.pi / 4)
    buf[0, i:j] += sig[: j - i] * gain * l * np.sqrt(2)
    buf[1, i:j] += sig[: j - i] * gain * r * np.sqrt(2)


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


# ───────── 배경음악: 잔잔한 C장조, 96BPM ─────────
music = np.zeros((2, N))
BEAT = 60 / 96
BAR = BEAT * 4
CHORDS = [
    [48, 60, 64, 67],  # C
    [47, 59, 62, 67],  # G/B
    [45, 57, 60, 64],  # Am
    [41, 57, 60, 65],  # F
]


def pad(freqs, dur):
    t = t_of(dur)
    s = sum(np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t) for f in freqs)
    env = np.minimum(1, t / 0.7) * np.minimum(1, (dur - t) / 0.9)
    return s * env / len(freqs)


def pluck(f, dur=0.9):
    t = t_of(dur)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t)
    return s * np.exp(-t * 5.5) * np.minimum(1, t / 0.006)


def bass(f, dur):
    t = t_of(dur)
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 1.6) * np.minimum(1, t / 0.02)


END_MUSIC = 50.0  # 끝 장면에서 C 화음으로 마무리
bars = int(END_MUSIC / BAR) + 1
for b in range(bars):
    start = b * BAR
    if start >= END_MUSIC:
        break
    ch = CHORDS[b % 4]
    add(music, start, pad([hz(n) for n in ch[1:]], BAR + 0.9), gain=0.16)
    if start >= 4:  # 저음은 '누가 쓰나요'부터
        add(music, start, bass(hz(ch[0]), BEAT * 2), gain=0.22)
        add(music, start + BEAT * 2, bass(hz(ch[0]), BEAT * 2), gain=0.16)
    arp = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12, ch[1] + 24, ch[3] + 12, ch[2] + 12, ch[3] + 12]
    for k, n in enumerate(arp):
        if start < 4 and k % 2:  # 처음 4초는 더 듬성듬성
            continue
        add(music, start + k * BEAT / 2, pluck(hz(n)), pan=-0.35 if k % 2 else 0.35, gain=0.10)

# 마무리 화음 (C, 길게 울리고 사라짐)
add(music, END_MUSIC, pad([hz(n) for n in [60, 64, 67, 72]], 8.0), gain=0.18)
add(music, END_MUSIC, bass(hz(48), 4.0), gain=0.22)
for k, n in enumerate([72, 76, 79, 84]):
    add(music, END_MUSIC + k * 0.18, pluck(hz(n), 1.6), pan=(k - 1.5) * 0.25, gain=0.09)

# 부드러운 저역 통과 + 처음·끝 페이드
sos = butter(2, 5200, 'low', fs=SR, output='sos')
music = sosfilt(sos, music, axis=1)
tt = np.arange(N) / SR
music *= np.clip(tt / 1.2, 0, 1) * np.clip((LENGTH - tt) / 3.0, 0, 1)
music *= 10 ** (-17 / 20) / np.max(np.abs(music))  # 최고 -17dBFS (효과음보다 뒤에)

# ───────── 효과음 ─────────
sfx = np.zeros((2, N))


def pop(pitch=1.0):
    t = t_of(0.16)
    f = (620 + 420 * np.minimum(1, t / 0.05)) * pitch
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 28) * np.minimum(1, t / 0.003)


def whoosh(dur=0.55):
    t = t_of(dur)
    noise = rng.standard_normal(len(t))
    sos_bp = butter(2, [700, 3200], 'band', fs=SR, output='sos')
    s = sosfilt(sos_bp, noise)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    return s * env / np.max(np.abs(s))


def click():
    t = t_of(0.06)
    s = np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 90)
    s[:80] += rng.standard_normal(80) * np.linspace(0.5, 0, 80)
    return s


def bell(f, dur=1.2):
    t = t_of(dur)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.2) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 7)
    return s * np.minimum(1, t / 0.004)


def rise(dur=1.6):
    t = t_of(dur)
    f = 420 + 380 * (t / dur) ** 1.5
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(1, t / 0.25) * np.clip((dur - t) / 0.15, 0, 1)
    return np.sin(ph) * env * (0.85 + 0.15 * np.sin(2 * np.pi * 9 * t))


# 장면 바뀔 때 (질문 → 누가 → 무엇이 좋은가 → 기능 컷 5개 → 끝)
for at in [4.0, 11.0, 23.0, 28.0, 33.0, 38.0, 44.0, 50.0]:
    add(sfx, at - 0.3, whoosh(), gain=0.09)

add(sfx, 0.25, bell(hz(79)), gain=0.10)  # 질문 등장
for at in [5.2, 7.0]:  # '누가 쓰나요' 카드 두 장
    add(sfx, at, pop(), gain=0.14)
for k, at in enumerate([12.0, 14.5, 17.0, 19.5]):  # '무엇이 좋은가요' 네 줄
    add(sfx, at, pop(1 + 0.08 * k), gain=0.14)
add(sfx, 28 + 1.3, click(), gain=0.22)  # 학교 찾기: 지역 누르기
add(sfx, 33 + 0.7, rise(1.6), gain=0.07)  # 찜하기: 길게 누르는 동안
add(sfx, 33 + 2.4, bell(hz(88)), gain=0.13)  # 찜 완료
add(sfx, 33 + 2.52, bell(hz(93)), gain=0.10)
add(sfx, 44 + 2.0, click(), gain=0.22)  # 토론: 찬성 고르기
for k, n in enumerate([84, 88, 91, 96]):  # 끝: QR 등장
    add(sfx, 50 + 1.6 + k * 0.09, bell(hz(n), 1.6), pan=(k - 1.5) * 0.3, gain=0.08)

# 전체 크기를 웹 영상 수준(약 -18 LUFS)으로 올리고, 높은 곳만 부드럽게 눌러 찢어지지 않게 한다.
mix = (music + sfx) * 10 ** (9 / 20)
knee = 0.7
over = np.abs(mix) > knee
mix[over] = np.sign(mix[over]) * (knee + (1 - knee) * np.tanh((np.abs(mix[over]) - knee) / (1 - knee)))
mix *= 0.89

out = 'public/trailer/trailer-audio.wav'
with wave.open(out, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
print(out, f'{LENGTH}s')
