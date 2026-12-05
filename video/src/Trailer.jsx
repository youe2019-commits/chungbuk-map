import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';

// 충북 지도 58초 홍보 트레일러 (충북 초·중학생 대상, 사회 수업용)
// 누가 쓰는지 → 무엇이 좋은지 → 기능 5컷(인구 → 학교 → 찜 → 지역 비교 → 토론) → QR 코드로 마무리
// 사진은 public/trailer/ (지금 앱을 컴퓨터 1280×800, 휴대폰 390×844로 촬영)
// 소리는 public/trailer/trailer-audio.wav (scripts/make-trailer-audio.py로 합성, 효과음 시각은 아래 시간표와 맞춤)

const FONT = '"Noto Sans CJK KR", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
const C = {
  bg: '#f4f2ea',
  ink: '#1c2a23',
  sub: '#55635a',
  green: '#22574a',
  teal: '#4a8090',
  mint: '#c6dcbc',
  paper: '#fffffc',
  heart: '#e0483e',
};

const FPS = 30;
const s = (sec) => Math.round(sec * FPS);
const ease = Easing.inOut(Easing.cubic);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};

const appear = (f, start, len = 14) => interpolate(f, [start, start + len], [0, 1], clamp);
const fade = (f, dur, len = 12) => interpolate(f, [0, len, dur - len, dur], [0, 1, 1, 0], clamp);
const rise = (op, px = 24) => `translateY(${(1 - op) * px}px)`;

// 장면 시간표 (초)
const ORDER = [
  ['hook', 4],
  ['who', 7],
  ['good', 12],
  ['montage', 27],
  ['end', 8],
];
const SCENES = {};
ORDER.reduce((at, [name, sec]) => {
  SCENES[name] = [s(at), s(sec)];
  return at + sec;
}, 0);
export const TRAILER_FRAMES = s(ORDER.reduce((sum, [, sec]) => sum + sec, 0));

// ───────── 화면 사진 (확대·이동) ─────────

// cam: 사진 좌표(컴퓨터 1280×800, 휴대폰 390×844)에서 보여 줄 가운데와 너비
const camAt = (f, keys) => {
  const frames = keys.map((k) => s(k.t));
  const pick = (name) =>
    frames.length === 1 ? keys[0][name] : interpolate(f, frames, keys.map((k) => k[name]), {easing: ease, ...clamp});
  return {cx: pick('cx'), cy: pick('cy'), w: pick('w')};
};

const Shot = ({src, src2, mix = 0, size, cam, width, height, overlay}) => {
  const k = width / cam.w;
  const tx = width / 2 - cam.cx * k;
  const ty = height / 2 - cam.cy * k;
  const img = {position: 'absolute', left: 0, top: 0, width: size[0], height: size[1]};
  return (
    <div style={{width, height, position: 'relative', overflow: 'hidden', background: '#dfe1da'}}>
      <div style={{position: 'absolute', left: 0, top: 0, transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${k})`}}>
        <Img src={staticFile(src)} style={img} />
        {src2 ? <Img src={staticFile(src2)} style={{...img, opacity: mix}} /> : null}
        {overlay}
      </div>
    </div>
  );
};

const Laptop = ({children, width}) => (
  <div style={{width: width + 28, padding: 14, borderRadius: 26, background: C.ink, boxShadow: '0 30px 70px rgba(20,40,30,.28)'}}>
    <div style={{borderRadius: 12, overflow: 'hidden'}}>{children}</div>
  </div>
);

const Phone = ({children, width}) => (
  <div style={{width: width + 28, padding: 14, borderRadius: 52, background: C.ink, boxShadow: '0 30px 70px rgba(20,40,30,.28)'}}>
    <div style={{borderRadius: 40, overflow: 'hidden'}}>{children}</div>
  </div>
);

// ───────── 간단한 아이콘 ─────────

const Icon = ({type, size = 84}) => {
  const st = {fill: 'none', stroke: '#fff', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round'};
  return (
    <div style={{width: size, height: size, borderRadius: 24, background: C.green, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 48 48">
        {type === 'student' && (
          <>
            <path {...st} d="M4 18 24 9l20 9-20 9z" />
            <path {...st} d="M12 22v10c0 3 6 6 12 6s12-3 12-6V22" />
            <path {...st} d="M44 18v12" />
          </>
        )}
        {type === 'book' && (
          <>
            <path {...st} d="M24 12c-5-4-12-4-18-2v28c6-2 13-2 18 2 5-4 12-4 18-2V10c-6-2-13-2-18 2z" />
            <path {...st} d="M24 12v28" />
          </>
        )}
        {type === 'parent' && (
          <>
            <path {...st} d="M6 22 24 8l18 14" />
            <path {...st} d="M11 19v21h26V19" />
            <path {...st} d="M20 40V29h8v11" />
          </>
        )}
        {type === 'teacher' && (
          <>
            <rect {...st} x="5" y="8" width="38" height="24" rx="2" />
            <path {...st} d="M12 16h14M12 23h20" />
            <path {...st} d="M18 32l-5 9M30 32l5 9" />
          </>
        )}
        {type === 'link' && (
          <>
            <rect {...st} x="14" y="5" width="20" height="38" rx="4" />
            <path {...st} d="M21 37h6" />
          </>
        )}
        {type === 'map' && (
          <>
            <path {...st} d="M5 11l12-5 14 5 12-5v31l-12 5-14-5-12 5z" />
            <path {...st} d="M17 6v31M31 11v31" />
          </>
        )}
        {type === 'pin' && (
          <>
            <path {...st} d="M24 43s-13-12.5-13-23a13 13 0 0 1 26 0c0 10.5-13 23-13 23z" />
            <circle {...st} cx="24" cy="20" r="5" />
          </>
        )}
        {type === 'talk' && (
          <>
            <path {...st} d="M5 9h24v15H15l-6 5v-5H5z" />
            <path {...st} d="M33 17h10v15h-4v5l-6-5H19v-4" />
          </>
        )}
        {type === 'heart' && (
          <path
            {...st}
            d="M24 41S6 30 6 17.5C6 11.7 10.5 7 16 7c3.5 0 6.4 1.9 8 4.7C25.6 8.9 28.5 7 32 7c5.5 0 10 4.7 10 10.5C42 30 24 41 24 41z"
          />
        )}
      </svg>
    </div>
  );
};

// ───────── 0:00–0:04 질문으로 시작 ─────────

const Hook = () => {
  const f = useCurrentFrame();
  const dur = SCENES.hook[1];
  const cam = camAt(f, [
    {t: 0, cx: 640, cy: 400, w: 1280},
    {t: 4, cx: 470, cy: 380, w: 900},
  ]);
  const q = appear(f, 6, 16);
  const tag = appear(f, s(1.8), 14);
  return (
    <AbsoluteFill style={{opacity: fade(f, dur, 10)}}>
      <Shot src="trailer/overview.webp" size={[1280, 800]} cam={cam} width={1920} height={1200} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(244,242,234,.15) 0%, rgba(244,242,234,.88) 58%, rgba(244,242,234,.96) 100%)'}} />
      <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 130}}>
        <div style={{fontSize: 86, lineHeight: 1.25, textAlign: 'center', fontWeight: 800, color: C.ink, opacity: q, transform: rise(q, 30), letterSpacing: -2}}>
          우리 동네엔 사람이 얼마나 살고,
          <br />
          어떤 학교가 있을까?
        </div>
        <div style={{marginTop: 26, fontSize: 40, fontWeight: 700, color: C.green, opacity: tag, transform: rise(tag)}}>
          충북 초·중학생의 사회 수업 지도 ‘충북 지도’
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ───────── 0:04–0:11 누가 쓰나요 ─────────

const PEOPLE = [
  ['book', '초등학생', '우리 동네 중학교를 미리 살펴봐요', 1.2],
  ['student', '중학생', '가고 싶은 고등학교를 찾아 찜해요', 3.0],
];

const Who = () => {
  const f = useCurrentFrame();
  const dur = SCENES.who[1];
  const title = appear(f, 4);
  const phone = appear(f, s(0.6), 18);
  const cam = camAt(f, [
    {t: 0, cx: 195, cy: 470, w: 390},
    {t: 7, cx: 195, cy: 470, w: 340},
  ]);
  return (
    <AbsoluteFill style={{background: C.bg, opacity: fade(f, dur)}}>
      <div style={{position: 'absolute', left: 230, top: 130, opacity: title, transform: rise(title)}}>
        <div style={{fontSize: 34, fontWeight: 700, color: C.teal}}>누가 쓰나요?</div>
        <div style={{fontSize: 68, fontWeight: 800, color: C.ink, marginTop: 8, letterSpacing: -1.5}}>
          충북 초·중학생의 사회 수업 지도
        </div>
      </div>
      <div style={{position: 'absolute', left: 230, top: 400, display: 'flex', flexDirection: 'column', gap: 44, width: 900}}>
        {PEOPLE.map(([icon, who, text, at]) => {
          const op = appear(f, s(at), 16);
          return (
            <div
              key={who}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 34,
                padding: '36px 40px',
                borderRadius: 28,
                background: C.paper,
                boxShadow: '0 10px 30px rgba(30,60,45,.10)',
                opacity: op,
                transform: `translateX(${(1 - op) * -60}px)`,
              }}
            >
              <Icon type={icon} />
              <div>
                <div style={{fontSize: 46, fontWeight: 800, color: C.green}}>{who}</div>
                <div style={{fontSize: 36, fontWeight: 600, color: C.ink, marginTop: 4}}>{text}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', left: 1250, top: 120, opacity: phone, transform: rise(phone, 40)}}>
        <Phone width={390}>
          <Shot src="trailer/mobile-overview.webp" size={[390, 844]} cam={cam} width={390} height={812} />
        </Phone>
      </div>
    </AbsoluteFill>
  );
};

// ───────── 0:11–0:23 무엇이 좋은가요 ─────────

// [아이콘, 제목, 설명, 나오는 초, 오른쪽 화면]
const GOODS = [
  ['map', '우리 동네에 몇 명이 사는지 한눈에', '충북 읍·면·동 153곳을 색으로 나눠, 청주 시내와 산골 마을의 차이가 바로 보여요', 1, 'trailer/overview.webp'],
  ['pin', '중·고등학교가 어디 있는지 지도 위에', '시·군을 누르고 읍·면을 고르면 그곳 학교만 카드로 나타나요', 3.5, 'trailer/select.webp'],
  ['heart', '관심 학교를 찜해서 나란히 비교', '학교 카드를 길게 누르면 하트, 찜한 학교만 모아 위치를 견줘 봐요', 6, 'trailer/favorites.webp'],
  ['talk', '매달 바뀌는 인구로 토론·투표', '청주와 다른 시·군의 인구를 비교하고, “균형 발전” 찬반과 이유를 친구들과 나눠요', 8.5, 'trailer/compare-debate.webp'],
];

const Good = () => {
  const f = useCurrentFrame();
  const dur = SCENES.good[1];
  const title = appear(f, 4);
  const laptop = appear(f, s(0.4), 18);
  // 장점 줄에 맞춰 오른쪽 화면을 바꾼다: 인구밀도 → 학교 카드 → 찜한 학교 → 토론 상자
  const cam = camAt(f, [
    {t: 0, cx: 640, cy: 400, w: 1280},
    {t: 12, cx: 640, cy: 410, w: 1180},
  ]);
  let cur = 0;
  GOODS.forEach((g, i) => {
    if (i > 0 && f >= s(g[3])) cur = i;
  });
  const next = Math.min(cur + 1, GOODS.length - 1);
  const mix = next > cur ? appear(f, s(GOODS[next][3]), 18) : 0;
  const base = GOODS[cur][4];
  const top = GOODS[next][4];
  return (
    <AbsoluteFill style={{background: C.bg, opacity: fade(f, dur)}}>
      <div style={{position: 'absolute', left: 120, top: 110, opacity: title, transform: rise(title)}}>
        <div style={{fontSize: 34, fontWeight: 700, color: C.teal}}>무엇이 좋은가요?</div>
        <div style={{fontSize: 64, fontWeight: 800, color: C.ink, marginTop: 8, letterSpacing: -1.5}}>
          보고, 찾고, 고르고, 함께 생각해요
        </div>
      </div>
      <div style={{position: 'absolute', left: 120, top: 300, display: 'flex', flexDirection: 'column', gap: 34, width: 990}}>
        {GOODS.map(([icon, head, text, at], i) => {
          const op = appear(f, s(at), 16);
          return (
            <div key={head} style={{display: 'flex', alignItems: 'center', gap: 30, opacity: op, transform: rise(op)}}>
              <Icon type={icon} size={88} />
              <div>
                <div style={{fontSize: 44, fontWeight: 800, color: C.ink, letterSpacing: -1}}>
                  <span style={{color: C.teal, marginRight: 14}}>{i + 1}</span>
                  {head}
                </div>
                <div style={{fontSize: 29, lineHeight: 1.4, fontWeight: 500, color: C.sub, marginTop: 6}}>{text}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{position: 'absolute', right: 80, top: 360, opacity: laptop, transform: rise(laptop, 40)}}>
        <Laptop width={660}>
          <Shot src={base} src2={top} mix={mix} size={[1280, 800]} cam={cam} width={660} height={412} />
        </Laptop>
      </div>
    </AbsoluteFill>
  );
};

// ───────── 0:23–0:50 기능 5컷 ─────────

// 화면 위 강조 (사진 좌표): 누르는 곳에 물결, 고른 버튼에 테두리
const Mark = ({f, mark, k}) => {
  const p = interpolate(f, [s(mark.at), s(mark.at + 0.9)], [0, 1], clamp);
  const on = interpolate(f, [s(mark.at), s(mark.at) + 6], [0, 1], clamp);
  if (mark.type === 'tap') {
    const r = (18 + 46 * p) / k;
    return (
      <div
        style={{
          position: 'absolute',
          left: mark.x - r,
          top: mark.y - r,
          width: 2 * r,
          height: 2 * r,
          borderRadius: '50%',
          border: `${5 / k}px solid ${C.green}`,
          background: 'rgba(34,87,74,.18)',
          opacity: on * (1 - p * 0.85),
        }}
      />
    );
  }
  return (
    <div
      style={{
        position: 'absolute',
        left: mark.x - mark.w / 2,
        top: mark.y - mark.h / 2,
        width: mark.w,
        height: mark.h,
        borderRadius: 10,
        border: `${5 / k}px solid #f2b134`,
        boxShadow: `0 0 ${16 / k}px #f2b134`,
        opacity: on,
      }}
    />
  );
};

const CLIPS = [
  {
    step: '인구 보기',
    text: '읍·면·동 153곳 인구밀도로, 사람이 많은 곳을 한눈에',
    dur: 5,
    src: 'trailer/overview.webp',
    device: 'laptop',
    cam: [
      {t: 0, cx: 640, cy: 400, w: 1280},
      {t: 4.6, cx: 440, cy: 410, w: 620},
    ],
  },
  {
    step: '학교 찾기',
    text: '지역을 누르면 그곳 중·고등학교가 카드로 나타나요',
    dur: 5,
    src: 'trailer/overview.webp',
    src2: 'trailer/select.webp',
    swap: [1.6, 2.3],
    device: 'laptop',
    mark: {type: 'tap', at: 1.3, x: 577, y: 349, until: 2.3},
    cam: [
      {t: 0, cx: 640, cy: 400, w: 1280},
      {t: 4.6, cx: 640, cy: 420, w: 1050},
    ],
  },
  {
    step: '찜하기',
    text: '학교 카드를 길게 누르면 찜! 하트로 바로 알려 줘요',
    dur: 5,
    src: 'trailer/heart-hold.webp',
    src2: 'trailer/heart-saved.webp',
    swap: [2.4, 2.9],
    device: 'phone',
    cam: [
      {t: 0, cx: 195, cy: 470, w: 390},
      {t: 1.8, cx: 120, cy: 440, w: 230},
      {t: 4.6, cx: 120, cy: 440, w: 230},
    ],
  },
  {
    step: '지역 비교',
    text: '매달 새 인구 자료로 청주와 다른 시·군을 비교해요',
    dur: 6,
    src: 'trailer/compare-top.webp',
    device: 'laptop',
    cam: [
      {t: 0, cx: 640, cy: 400, w: 1280},
      {t: 2.2, cx: 640, cy: 420, w: 660},
      {t: 5.6, cx: 640, cy: 470, w: 620},
    ],
  },
  {
    step: '토론·투표',
    text: '균형 발전, 내 생각은? 찬반을 고르고 이유를 나눠요',
    dur: 6,
    src: 'trailer/compare-debate.webp',
    device: 'laptop',
    mark: {type: 'box', at: 2.0, x: 553, y: 475, w: 176, h: 52},
    cam: [
      {t: 0, cx: 640, cy: 400, w: 1280},
      {t: 1.8, cx: 640, cy: 470, w: 760},
      {t: 5.6, cx: 640, cy: 480, w: 720},
    ],
  },
];
const CLIP_START = [];
CLIPS.reduce((at, c) => {
  CLIP_START.push(s(at));
  return at + c.dur;
}, 0);

const Clip = ({clip, index}) => {
  const f = useCurrentFrame();
  const dur = s(clip.dur);
  const op = fade(f, dur, 9);
  const cap = appear(f, 4, 12);
  const cam = camAt(f, clip.cam);
  const mix = clip.swap ? interpolate(f, [s(clip.swap[0]), s(clip.swap[1])], [0, 1], clamp) : 0;
  const laptop = clip.device === 'laptop';
  const k = 1300 / cam.w;
  const showMark = clip.mark && (!clip.mark.until || f < s(clip.mark.until));
  return (
    <AbsoluteFill style={{background: C.bg, opacity: op}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 56, display: 'flex', justifyContent: 'center', opacity: cap, transform: rise(cap, 16)}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 22}}>
          <span style={{padding: '8px 22px', borderRadius: 999, background: C.green, color: '#fff', fontSize: 30, fontWeight: 700}}>
            {clip.step}
          </span>
          <span style={{fontSize: 50, fontWeight: 800, color: C.ink, letterSpacing: -1}}>{clip.text}</span>
        </div>
      </div>
      <AbsoluteFill style={{top: 170, alignItems: 'center', justifyContent: 'flex-start'}}>
        {laptop ? (
          <Laptop width={1300}>
            <Shot
              src={clip.src}
              src2={clip.src2}
              mix={mix}
              size={[1280, 800]}
              cam={cam}
              width={1300}
              height={812}
              overlay={showMark ? <Mark f={f} mark={clip.mark} k={k} /> : null}
            />
          </Laptop>
        ) : (
          <div style={{display: 'flex', alignItems: 'center', gap: 80}}>
            <Phone width={400}>
              <Shot src={clip.src} src2={clip.src2} mix={mix} size={[390, 844]} cam={cam} width={400} height={820} />
            </Phone>
            <div style={{width: 560}}>
              <HeartSteps f={f} mix={mix} />
            </div>
          </div>
        )}
      </AbsoluteFill>
      <div style={{position: 'absolute', right: 70, bottom: 40, fontSize: 26, fontWeight: 700, color: C.sub}}>
        {index + 1} / {CLIPS.length}
      </div>
    </AbsoluteFill>
  );
};

const HeartSteps = ({f, mix}) => {
  const a = appear(f, s(0.8));
  const b = appear(f, s(2.6));
  const row = (op, on, big, text) => (
    <div style={{display: 'flex', alignItems: 'center', gap: 24, opacity: op, transform: rise(op)}}>
      <svg width={big ? 76 : 44} height={big ? 76 : 44} viewBox="0 0 48 48" style={{flexShrink: 0}}>
        <path
          fill={on ? C.heart : '#d9dcd6'}
          d="M24 41S6 30 6 17.5C6 11.7 10.5 7 16 7c3.5 0 6.4 1.9 8 4.7C25.6 8.9 28.5 7 32 7c5.5 0 10 4.7 10 10.5C42 30 24 41 24 41z"
        />
      </svg>
      <div style={{fontSize: 40, fontWeight: 700, color: on ? C.ink : C.sub}}>{text}</div>
    </div>
  );
  return (
    <div style={{display: 'flex', flexDirection: 'column', gap: 46}}>
      {row(a, mix < 0.5, true, '누르는 동안 하트가 커지면')}
      {row(b, mix >= 0.5, false, '작아져 남으면 찜 완료!')}
    </div>
  );
};

const Montage = () => (
  <AbsoluteFill style={{background: C.bg}}>
    {CLIPS.map((clip, i) => (
      <Sequence key={i} from={CLIP_START[i]} durationInFrames={s(clip.dur)}>
        <Clip clip={clip} index={i} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

// ───────── 0:50–0:58 QR 코드로 마무리 ─────────

const End = () => {
  const f = useCurrentFrame();
  const dur = SCENES.end[1];
  const a = appear(f, 4, 16);
  const b = appear(f, s(1), 16);
  const qr = appear(f, s(1.6), 18);
  const pulse = 1 + 0.025 * Math.sin((f / FPS) * Math.PI * 1.2) * appear(f, s(3), 20);
  return (
    <AbsoluteFill style={{background: C.bg, opacity: interpolate(f, [0, 12], [0, 1], clamp)}}>
      <div style={{position: 'absolute', left: 150, top: 230, width: 1000}}>
        <div style={{fontSize: 40, fontWeight: 700, color: C.teal, opacity: a, transform: rise(a)}}>
          인구를 보고, 학교를 찾고, 함께 생각하는
        </div>
        <div style={{fontSize: 150, fontWeight: 900, color: C.green, letterSpacing: -4, marginTop: 6, opacity: a, transform: rise(a, 30)}}>
          충북 지도
        </div>
        <div style={{fontSize: 36, fontWeight: 600, color: C.ink, marginTop: 30, lineHeight: 1.5, opacity: b, transform: rise(b)}}>
          충북 초·중학생의 사회 수업 지도
        </div>
        <div
          style={{
            display: 'inline-block',
            marginTop: 40,
            padding: '16px 30px',
            borderRadius: 16,
            background: C.paper,
            boxShadow: '0 6px 20px rgba(30,60,45,.08)',
            fontSize: 34,
            fontWeight: 700,
            color: C.green,
            opacity: b,
            transform: rise(b),
          }}
        >
          youe2019-commits.github.io/chungbuk-map/dist/
        </div>
      </div>
      <div style={{position: 'absolute', right: 170, top: 200, textAlign: 'center', opacity: qr, transform: `${rise(qr, 30)} scale(${pulse})`}}>
        <div style={{padding: 26, borderRadius: 32, background: '#fff', boxShadow: '0 24px 60px rgba(20,40,30,.18)'}}>
          <Img src={staticFile('trailer/qr.png')} style={{width: 480, height: 480, display: 'block'}} />
        </div>
        <div style={{marginTop: 26, fontSize: 36, fontWeight: 800, color: C.ink}}>휴대폰 카메라로 비춰 보세요</div>
        <div style={{marginTop: 6, fontSize: 28, fontWeight: 500, color: C.sub}}>설치 없이 바로 열려요</div>
      </div>
    </AbsoluteFill>
  );
};

// ───────── 전체 ─────────

const PARTS = {hook: Hook, who: Who, good: Good, montage: Montage, end: End};

export const ChungbukTrailer = () => (
  <AbsoluteFill style={{background: C.bg, fontFamily: FONT, wordBreak: 'keep-all'}}>
    <Audio src={staticFile('trailer/trailer-audio.wav')} />
    {ORDER.map(([name]) => {
      const Part = PARTS[name];
      return (
        <Sequence key={name} from={SCENES[name][0]} durationInFrames={SCENES[name][1]}>
          <Part />
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
