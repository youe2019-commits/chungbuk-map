# 소개 영상(ChungbukIntro) 배경음악·효과음 만들기 (외부 음원 없이 직접 합성)
# 실행: python3 scripts/make-intro-audio.py  →  public/audio/intro-audio.mp3
# 트레일러와 다른 곡: G장조, 92BPM, 밝고 통통 튀는 피아노(장화음 위주, 높은 음역). 자막을 읽는 영상이라 트레일러보다 조용하게.
# 효과음 시각(초)은 src/ChungbukIntro.jsx 장면 시간표(ORDER)와 각 장면 안의 시각에 맞춘다.
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
LENGTH = 178.0
N = int(SR * LENGTH)
rng = np.random.default_rng(11)

# 장면 시작 (초) — ORDER와 같게
SCENE = {}
_at = 0
for name, sec in [('intro', 12), ('density', 21), ('select', 20), ('danyang', 12), ('city', 20),
                  ('heart', 20), ('cards', 19), ('list', 16), ('compare', 26), ('outro', 12)]:
    SCENE[name] = _at
    _at += sec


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


def piano(f, dur=1.4, decay=4.2):
    t = t_of(dur)
    s = np.sin(2 * np.pi * f * t) + 0.28 * np.sin(4 * np.pi * f * t) + 0.09 * np.sin(6 * np.pi * f * t)
    s += 0.04 * np.sin(2 * np.pi * f * 1.003 * t)  # 살짝 겹친 울림
    return s * np.exp(-t * decay) * np.minimum(1, t / 0.006)


# ───────── 배경음악 ─────────
music = np.zeros((2, N))
BEAT = 60 / 92
BAR = BEAT * 4  # 약 2.6초
# [왼손 근음, 오른손 화음 세 음]
PROG_A = [[43, 59, 62, 67], [38, 57, 62, 66], [36, 60, 64, 67], [38, 57, 62, 66]]  # G D C D
PROG_B = [[36, 60, 64, 67], [43, 59, 62, 67], [38, 57, 62, 66], [43, 59, 62, 67]]  # C G D G
# 오른손: (박, 화음 안의 몇 번째 음, 옥타브 올림)
RIGHT = [(0, 0, 24), (0.75, 1, 24), (1.5, 2, 24), (2, 1, 24), (2.5, 2, 24), (3, 0, 36), (3.5, 2, 24)]
RIGHT_SPARSE = [(0, 0, 24), (2, 2, 24), (3, 0, 36)]
# 두 마디마다 높은 음역에 얹는 짧은 선율 (화음 안의 음으로)
MELODY = [(0, 2, 36), (1, 1, 36), (1.5, 2, 36), (2, 0, 36)]

END_BAR = int((SCENE['outro'] + 7.5) // BAR)  # 마지막 화음을 치는 마디
for b in range(END_BAR):
    start = b * BAR
    section = (b // 8) % 2
    ch = (PROG_A if section == 0 else PROG_B)[b % 4]
    sparse = start < SCENE['density'] - 0.5
    add(music, start, piano(hz(ch[0] + 12), 2.6, 2.0), gain=0.05)  # 왼손
    if not sparse:
        add(music, start + 2 * BEAT, piano(hz(ch[0] + 19), 2.0, 2.4), gain=0.035)
    for beat, idx, up in RIGHT_SPARSE if sparse else RIGHT:
        add(music, start + beat * BEAT, piano(hz(ch[1 + idx] + up - 12)), pan=0.25 if idx % 2 else -0.25, gain=0.045)
    if b % 2 == 1 and not sparse:
        for beat, idx, up in MELODY:
            add(music, start + beat * BEAT, piano(hz(ch[1 + idx] + up - 12), 1.4, 3.6), gain=0.03)

# 마지막: G 화음을 천천히 펼쳐 치고 울림이 사라짐
end = END_BAR * BAR
for k, n in enumerate([43, 55, 59, 62, 67, 71, 74, 79]):
    add(music, end + k * 0.12, piano(hz(n), 6.0, 0.9), pan=(k - 2.5) * 0.12, gain=0.045)

sos = butter(2, 7500, 'low', fs=SR, output='sos')
music = sosfilt(sos, music, axis=1)
tt = np.arange(N) / SR
music *= np.clip(tt / 1.5, 0, 1) * np.clip((LENGTH - tt) / 2.5, 0, 1)
music *= 10 ** (-17 / 20) / np.max(np.abs(music))

# ───────── 효과음 (트레일러보다 더 작게) ─────────
sfx = np.zeros((2, N))


def pop(pitch=1.0):
    t = t_of(0.16)
    f = (560 + 360 * np.minimum(1, t / 0.05)) * pitch
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 28) * np.minimum(1, t / 0.003)


def swish(dur=0.6):
    t = t_of(dur)
    s = sosfilt(butter(2, [250, 1300], 'band', fs=SR, output='sos'), rng.standard_normal(len(t)))
    return s * np.sin(np.pi * t / dur) ** 2 / np.max(np.abs(s))


def click():
    t = t_of(0.05)
    s = np.sin(2 * np.pi * 1600 * t) * np.exp(-t * 110)
    s[:60] += rng.standard_normal(60) * np.linspace(0.3, 0, 60)
    return s


def bell(f, dur=1.3):
    t = t_of(dur)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 3.0) + 0.3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 7)
    return s * np.minimum(1, t / 0.004)


S = SCENE
add(sfx, 0.3, bell(hz(74)), gain=0.05)  # 첫 질문
for name in ['density', 'select', 'danyang', 'city', 'heart', 'cards', 'list', 'compare', 'outro']:
    add(sfx, S[name] - 0.35, swish(), gain=0.02)  # 장면 바뀜
for name in ['density', 'select', 'danyang', 'city', 'heart', 'cards', 'list', 'compare']:
    add(sfx, S[name] + 1.5, pop(), gain=0.04)  # '내가 AI에게 한 요청' 등장
for at in [S['density'] + 11, S['select'] + 11, S['compare'] + 7.5, S['compare'] + 14.5]:
    add(sfx, at, pop(1.12), gain=0.04)  # 두 번째·세 번째 요청으로 바뀜
add(sfx, S['danyang'] + 6, click(), gain=0.07)  # 단성면 고르기
add(sfx, S['heart'] + 11.2, bell(hz(86)), gain=0.045)  # 찜 완료 하트
add(sfx, S['heart'] + 11.32, bell(hz(91)), gain=0.035)
add(sfx, S['cards'] + 9.5, bell(hz(81)), gain=0.045)  # 옥천중 점과 카드
for at in [5.5, 7.5, 9.5]:
    add(sfx, S['list'] + at, click(), gain=0.07)  # ▲ ▼ 삭제
add(sfx, S['compare'] + 17.5, click(), gain=0.07)  # 찬성 고르기
for k, n in enumerate([79, 83, 86, 91]):  # 마지막 앱 이름·QR
    add(sfx, S['outro'] + 8.5 + k * 0.1, bell(hz(n), 1.6), pan=(k - 1.5) * 0.3, gain=0.035)

mix = (music + sfx) * 10 ** (13.5 / 20)
knee = 0.7
over = np.abs(mix) > knee
mix[over] = np.sign(mix[over]) * (knee + (1 - knee) * np.tanh((np.abs(mix[over]) - knee) / (1 - knee)))
mix *= 0.89

tmp = '/tmp/intro-audio.wav'
with wave.open(tmp, 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes())
os.makedirs('public/audio', exist_ok=True)
out = 'public/audio/intro-audio.mp3'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', '192k', out], check=True)
print(out, f'{LENGTH}s')
