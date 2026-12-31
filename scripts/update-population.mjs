// 충북(그리고 세종·경기 화성·평택·오산·용인) 읍·면·동 인구를 행정안전부 주민등록 인구 API에서 받아 지도 데이터를 갱신한다.
// API: 행정안전부_행정동별(통반단위) 성/연령별 주민등록 인구수 (data.go.kr 15108072)
// GitHub Actions(.github/workflows/update-population.yml)에서 매달 실행. 인증키는 DATA_GO_KR_KEY 비밀값.
// 행정동이 하나라도 맞지 않거나 숫자가 이상하면 지도 데이터는 그대로 두고 보고서만 남긴다.
import fs from 'node:fs';

const ENDPOINT = 'https://apis.data.go.kr/1741000/admmSexdAgePpltn';
const SIDO_CODE = '4300000000'; // 충청북도
const DATA = 'dist/population-density.js';
const STATS = 'dist/statistics.js';
const INDEX = 'dist/index.html';
const REGION_STATS = 'dist/region-stats.js';
// 지역 비교(수도권 ↔ 충북)에 쓰는 시·도
const CAPITAL = [['서울', '1100000000'], ['인천', '2800000000'], ['경기', '4100000000']];
const REPORT = 'scripts/population-update-log.md';
// 충북 밖에서 누를 수 있는 세종·경기 다섯 도시의 읍·면·동 인구(인구밀도 색). 문제가 있으면 이 파일만 그대로 둔다.
const NEARBY = 'dist/nearby-areas.js';

const key = process.env.DATA_GO_KR_KEY;
const lines = [];
const note = (text) => {
  console.log(text);
  lines.push(text);
};

// 한국 시각
const now = new Date(Date.now() + 9 * 3600 * 1000);
const stamp = now.toISOString().slice(0, 16).replace('T', ' ');
const ym = (date) => `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
const monthsBack = (n) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1));
const label = (yyyymm) => `${yyyymm.slice(0, 4)}년 ${Number(yyyymm.slice(4))}월`;

function finish(status, extra = []) {
  const body = [`# 인구 자동 갱신 기록`, ``, `- 실행: ${stamp} (한국 시각)`, `- 결과: **${status}**`, ...extra, ``, ...lines.map((l) => `    ${l}`), ``].join('\n');
  fs.writeFileSync(REPORT, body);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `status=${status}\n`);
  process.exit(0);
}

// ── 지금 데이터 읽기 ──
const dataSrc = fs.readFileSync(DATA, 'utf8');
const rowsMatch = dataSrc.match(/const dongPopulation=(\[.*\]);/s);
const monthMatch = dataSrc.match(/const dongPopulationMonth='([^']*)';/);
if (!rowsMatch || !monthMatch) {
  note('population-density.js 형식을 읽지 못했습니다.');
  finish('실패');
}
const rows = JSON.parse(rowsMatch[1]);
const currentMonth = monthMatch[1];
note(`지금 데이터: ${currentMonth}, 행정동 ${rows.length}곳`);

if (!key) {
  note('DATA_GO_KR_KEY 비밀값이 없습니다.');
  finish('실패');
}

// ── API 호출 ──
function findItems(node) {
  // 응답 구조가 문서에 없어서, 객체 배열을 찾아 쓴다.
  if (Array.isArray(node)) return node.length && typeof node[0] === 'object' ? node : null;
  if (node && typeof node === 'object') {
    for (const value of Object.values(node)) {
      const found = findItems(value);
      if (found) return found;
    }
  }
  return null;
}
function findNumber(node, name) {
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k.toLowerCase() === name.toLowerCase() && Number.isFinite(Number(v))) return Number(v);
      const found = findNumber(v, name);
      if (found != null) return found;
    }
  }
  return null;
}

// 일시적인 네트워크 오류는 3번까지 다시 시도한다.
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url);
      return {status: response.status, text: await response.text()};
    } catch (error) {
      // 'fetch failed'만으로는 원인을 알 수 없어 실제 원인(시간 초과, 연결 거부 등)을 붙인다.
      if (attempt >= 3) throw new Error(`${error.message} (${error.cause?.code || error.cause?.message || '원인 모름'})`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

// 문서에 기능 이름(오퍼레이션)이 없어 후보를 차례로 시도하고, 맞는 것을 기억한다.
const OPERATIONS = ['/selectAdmmSexdAgePpltn', '', '/getAdmmSexdAgePpltn', '/selectAdmmSexdAgePpltnList'];
let operation = null;
async function call(admmCd, month, pageNo, lv = '3') {
  const params = new URLSearchParams({
    serviceKey: key, admmCd, srchFrYm: month, srchToYm: month,
    lv, regSeCd: '1', type: 'JSON', numOfRows: '100', pageNo: String(pageNo),
  });
  if (operation == null) {
    for (const op of OPERATIONS) {
      const test = (await get(`${ENDPOINT}${op}?${params}`)).text;
      if (!test.includes('NO_OPENAPI_SERVICE_ERROR')) {
        operation = op;
        note(`맞는 주소: ${ENDPOINT}${op}`);
        break;
      }
      note(`없는 주소: ${ENDPOINT}${op}`);
    }
    if (operation == null) throw new Error('맞는 API 주소를 찾지 못했습니다.');
  }
  const response = await get(`${ENDPOINT}${operation}?${params}`);
  const text = response.text;
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${response.status}, JSON이 아닌 응답: ${text.slice(0, 300).replace(/\s+/g, ' ')}`);
  }
  return json;
}

async function fetchAll(admmCd, month, lv = '3', quiet = false) {
  const items = [];
  for (let page = 1; page <= 20; page++) {
    const json = await call(admmCd, month, page, lv);
    const found = findItems(json) || [];
    if (page === 1 && !quiet) {
      const head = JSON.stringify(json).slice(0, 400);
      note(`응답(${admmCd}, lv ${lv}, ${month}) 앞부분: ${head}`);
    }
    items.push(...found);
    const total = findNumber(json, 'totalCount');
    if (!found.length || (total != null && items.length >= total) || found.length < 100) break;
  }
  return items;
}

// 항목 이름을 값으로 알아낸다(영문 이름이 문서에 없음).
function pickFields(item) {
  const keys = Object.keys(item);
  const num = (k) => Number.isFinite(Number(String(item[k]).replace(/,/g, '')));
  const code = keys.find((k) => /^\d{10}$/.test(String(item[k])) && /adm|cd/i.test(k)) || keys.find((k) => /^\d{10}$/.test(String(item[k])));
  const total = keys.find((k) => /tot/i.test(k) && num(k));
  // 연령별 항목(male50AgeNmprCnt 등)이 아니라 전체 남녀 인구(maleNmprCnt, femlNmprCnt)를 고른다.
  const male = keys.find((k) => /^male/i.test(k) && !/\d/.test(k) && num(k));
  const female = keys.find((k) => /^fem/i.test(k) && !/\d/.test(k) && num(k));
  return {code, total, male, female};
}
const toNumber = (v) => Number(String(v).replace(/,/g, ''));

let month = null;
let byCode = null;
let fields = null;
const currentYm = (() => {
  const m = currentMonth.match(/(\d{4})년 (\d{1,2})월/);
  return m ? m[1] + m[2].padStart(2, '0') : '000000';
})();
for (const back of [1, 2]) {
  const candidate = ym(monthsBack(back));
  // 지금 지도 자료보다 오래된 달로는 절대 되돌리지 않는다.
  if (candidate < currentYm) {
    note(`${label(candidate)}은 지금 자료(${currentMonth})보다 오래되어 건너뜁니다.`);
    break;
  }
  try {
    let items = await fetchAll(SIDO_CODE, candidate);
    const sggCodes = [...new Set(rows.map((r) => r.code.slice(0, 5) + '00000'))];
    if (!items.length) {
      // 충북 전체 코드로는 읍·면·동이 오지 않으면 시·군·구별로 받는다.
      note(`충북 전체 코드로는 자료가 없어 시·군·구 ${sggCodes.length}곳별로 받습니다.`);
      for (const [index, sgg] of sggCodes.entries()) items.push(...(await fetchAll(sgg, candidate, '3', index > 0)));
    }
    if (!items.length) {
      // 진단: 읍·면·동 하나를 단일 조회로 물어본다.
      await fetchAll(rows[0].code, candidate, '7');
      await fetchAll(sggCodes[0], candidate, '6');
      note(`${label(candidate)}: 자료 없음`);
      continue;
    }
    fields = pickFields(items[0]);
    note(`찾은 항목 이름: ${JSON.stringify(fields)} / 전체 항목: ${Object.keys(items[0]).join(', ')}`);
    let map = new Map(items.filter((i) => fields.code && i[fields.code]).map((i) => [String(i[fields.code]), i]));
    // 시도 코드로 읍·면·동이 다 오지 않으면 시·군·구별로 다시 받는다.
    if (rows.some((r) => !map.has(r.code))) {
      note('시도 단위 응답에 없는 행정동이 있어 시·군·구별로 다시 받습니다.');
      for (const sgg of sggCodes) {
        const more = await fetchAll(sgg, candidate);
        for (const i of more) if (fields.code && i[fields.code]) map.set(String(i[fields.code]), i);
      }
    }
    month = candidate;
    byCode = map;
    break;
  } catch (error) {
    note(`${label(candidate)} 호출 오류: ${error.message}`);
    // 진단: 공공데이터포털 다른 주소에는 닿는지 확인한다(해외 접속 차단인지, API만 문제인지).
    for (const url of ['https://www.data.go.kr/', 'http://apis.data.go.kr/', 'https://apis.data.go.kr/']) {
      try {
        const r = await fetch(url, {signal: AbortSignal.timeout(15000)});
        note(`진단 ${url}: HTTP ${r.status}`);
      } catch (e) {
        note(`진단 ${url}: 연결 안 됨 (${e.cause?.code || e.name})`);
      }
    }
    // 가장 최근 달에서 오류가 나면 더 오래된 달로 넘어가지 않고 멈춘다.
    break;
  }
}

if (!month) finish(lines.some((l) => l.includes('호출 오류')) ? '실패' : '변경 없음', ['- 새 달 자료를 받지 못해 지금 자료를 그대로 둡니다.']);
if (!fields.code || !fields.total) finish('실패', ['- 원인: 응답에서 행정기관코드나 총인구수 항목을 찾지 못했습니다.']);
note(`받은 자료: ${label(month)}, ${byCode.size}건`);

// ── 맞춰 보기 ──
const missing = rows.filter((r) => !byCode.has(r.code));
if (missing.length) {
  finish('실패', [`- 원인: API 자료에 없는 행정동 ${missing.length}곳 (행정동 개편이면 경계 자료도 고쳐야 합니다)`, ...missing.map((r) => `  - ${r.region} ${r.name} (${r.code})`)]);
}
const jumps = [];
const updated = rows.map((r) => {
  const people = toNumber(byCode.get(r.code)[fields.total]);
  const diff = people - r.people;
  if (r.people > 0 && Math.abs(diff) > 500 && Math.abs(diff) / r.people > 0.3) jumps.push(`${r.region} ${r.name}: ${r.people} → ${people}`);
  // 청주 구 소개 카드의 인구 특징용: 0~9세와 60세 이상 인구도 함께 적는다.
  const age = bands([byCode.get(r.code)]);
  return {...r, people, kids: age.age0to9, seniors: age.age60plus};
});
if (updated.some((r) => !Number.isFinite(r.people) || r.people < 0)) finish('실패', ['- 원인: 인구 숫자가 올바르지 않습니다.']);
if (jumps.length) finish('실패', ['- 원인: 한 달 사이 30% 넘게 바뀐 행정동이 있어 확인이 필요합니다.', ...jumps.map((j) => `  - ${j}`)]);

const totalBefore = rows.reduce((s, r) => s + r.people, 0);
const totalAfter = updated.reduce((s, r) => s + r.people, 0);

// ── 지역 비교 자료 (전체, 0~9세, 60세 이상) ──
// API는 나이를 10살 단위로만 주므로 0~9세와 60세 이상을 쓴다.
function bands(items) {
  const out = {total: 0, age0to9: 0, age60plus: 0};
  for (const i of items) {
    out.total += toNumber(i[fields.total]);
    for (const sex of ['male', 'feml']) {
      out.age0to9 += toNumber(i[`${sex}0AgeNmprCnt`] ?? 0);
      for (const age of [60, 70, 80, 90, 100]) out.age60plus += toNumber(i[`${sex}${age}AgeNmprCnt`] ?? 0);
    }
  }
  return out;
}
const oldRegionSrc = fs.existsSync(REGION_STATS) ? fs.readFileSync(REGION_STATS, 'utf8') : '';
const oldRegion = (() => {
  try {
    return JSON.parse(oldRegionSrc.match(/const regionCompare=(\{.*\});/s)[1]);
  } catch {
    return null;
  }
})();
const regionCompare = {month: label(month), chungbuk: {}, capital: {}};
for (const region of [...new Set(rows.map((r) => r.region))]) {
  regionCompare.chungbuk[region] = bands(rows.filter((r) => r.region === region).map((r) => byCode.get(r.code)));
}
for (const [name, code] of CAPITAL) {
  let found = null;
  for (const lv of ['5', '1', '2']) {
    try {
      const items = await fetchAll(code, month, lv, true);
      const own = items.filter((i) => String(i[fields.code]) === code);
      const pick = own.length ? own : lv === '2' ? items : [];
      const value = pick.length ? bands(pick) : null;
      if (value && value.total > 1000000) {
        found = value;
        note(`${name}: lv ${lv}로 받음 (${value.total.toLocaleString('ko-KR')}명)`);
        break;
      }
    } catch (error) {
      note(`${name} lv ${lv} 오류: ${error.message}`);
    }
  }
  if (!found && oldRegion?.capital?.[name]) {
    note(`${name}: 받지 못해 예전 자료(${oldRegion.month})를 그대로 씁니다.`);
    found = oldRegion.capital[name];
  }
  if (found) regionCompare.capital[name] = found;
}
const capitalOk = CAPITAL.every(([name]) => regionCompare.capital[name]);
if (!capitalOk) {
  note('수도권 인구를 받지 못했습니다. 지역 비교의 수도권 탭은 예전 숫자를 씁니다.');
  delete regionCompare.capital;
}
// ── 세종·경기 읍·면·동 인구 ──
let nearbyChanged = false;
const nearbyLines = [];
if (fs.existsSync(NEARBY)) {
  const nearbySrc = fs.readFileSync(NEARBY, 'utf8');
  const nm = nearbySrc.match(/const nearbyPopulation=(\[.*\]);/s);
  const nmm = nearbySrc.match(/const nearbyPopulationMonth='([^']*)';/);
  if (nm && nmm) {
    const nearRows = JSON.parse(nm[1]);
    const got = new Map();
    for (const sgg of [...new Set(nearRows.map((r) => r.code.slice(0, 5) + '00000'))]) {
      try {
        for (const i of await fetchAll(sgg, month, '3', true)) if (i[fields.code]) got.set(String(i[fields.code]), i);
      } catch (error) {
        note(`세종·경기 ${sgg} 호출 오류: ${error.message}`);
      }
    }
    // 경계 자료보다 나중에 나뉜 행정동(예: 평택 고덕동 → 고덕1·2동)은 줄의 merge 코드들을 더해 쓴다.
    const partsOf = (r) => r.merge || [r.code];
    const lost = nearRows.filter((r) => !partsOf(r).some((code) => got.has(code)));
    const nearJumps = [];
    const next = nearRows.map((r) => {
      const found = partsOf(r).filter((code) => got.has(code));
      if (!found.length) return r;
      const people = found.reduce((sum, code) => sum + toNumber(got.get(code)[fields.total]), 0);
      if (r.people > 0 && Math.abs(people - r.people) > 500 && Math.abs(people - r.people) / r.people > 0.3) nearJumps.push(`${r.name}: ${r.people} → ${people}`);
      // 구·읍·면 소개 카드의 인구 특징용: 0~9세와 60세 이상 인구도 함께 적는다.
      const age = bands(found.map((code) => got.get(code)));
      return {...r, people, kids: age.age0to9, seniors: age.age60plus};
    });
    // 몇 곳만 빠졌으면(새로 생긴 행정동 등) 그곳만 회색으로 두고 나머지는 갱신한다. 많이 빠지면 모두 그대로 둔다.
    const known = new Set(nearRows.flatMap(partsOf));
    const extra = [...got.entries()].filter(([code]) => !known.has(code) && !/0{5}$/.test(code));
    if (lost.length) note(`세종·경기 자료에 없는 행정동 ${lost.length}곳: ${lost.map((r) => `${r.name} ${r.code}`).join(', ')}${extra.length ? ` / 자료에만 있는 코드: ${extra.map(([code, i]) => `${code}${i.admmNm || i.stdgNm || i.dongNm ? ' ' + (i.admmNm || i.stdgNm || i.dongNm) : ''}`).join(', ')}` : ''}`);
    if (lost.length > Math.max(3, nearRows.length * 0.1) || nearJumps.length || next.some((r) => r.people != null && (!Number.isFinite(r.people) || r.people < 0))) {
      note(`세종·경기 인구는 그대로 둡니다. 자료에 없는 행정동 ${lost.length}곳${lost.length ? ' (' + lost.map((r) => `${r.name} ${r.code}`).join(', ') + ')' : ''}, 30% 넘게 바뀐 곳 ${nearJumps.length}곳${nearJumps.length ? ' (' + nearJumps.join(', ') + ')' : ''}`);
      nearbyLines.push('- 세종·경기 읍·면·동 인구: 확인이 필요해 그대로 둠(아래 기록 참고)');
    } else {
      const out = nearbySrc.replace(nm[1], () => JSON.stringify(next)).replace(nmm[0], `const nearbyPopulationMonth='${label(month)}';`);
      if (out !== nearbySrc) {
        fs.writeFileSync(NEARBY, out);
        nearbyChanged = true;
      }
      const sum = (region) => next.filter((r) => r.region === region).reduce((s, r) => s + (r.people || 0), 0).toLocaleString('ko-KR');
      const regions = [...new Set(next.map((r) => r.region))];
      nearbyLines.push(`- 세종·경기 읍·면·동 인구: ${label(month)} ${nearbyChanged ? '갱신' : '그대로'} (${regions.map((r) => `${r.replace('특별자치시', '')} ${sum(r)}명`).join(', ')})${lost.length ? `, 자료에 없는 ${lost.length}곳은 회색` : ''}`);
    }
  }
}

const regionSrc = `// 지역 비교용 인구·연령(0~9세, 60세 이상): 행정안전부 행정동별 주민등록 인구 API(${label(month)}), 매달 자동 갱신\nconst regionCompare=${JSON.stringify(regionCompare)};\n`;
const regionChanged = regionSrc !== oldRegionSrc;
if (regionChanged) fs.writeFileSync(REGION_STATS, regionSrc);

// 나이대 자료가 아직 없으면(처음 한 번) 같은 달이라도 다시 쓴다.
if (label(month) === currentMonth && totalBefore === totalAfter && rows.every((r) => Number.isFinite(r.kids))) {
  if (!regionChanged && !nearbyChanged) finish('변경 없음', [`- 이미 ${currentMonth} 자료입니다.`, ...nearbyLines]);
  const version = stamp.replace(/-/g, '').replace(' ', '-').replace(':', '');
  fs.writeFileSync(INDEX, fs.readFileSync(INDEX, 'utf8').replace(/\?v=\d{8}-\d{4}/g, `?v=${version}`));
  finish('갱신', [`- 충북 인구밀도는 이미 ${currentMonth} 자료라 그대로 두고, ${regionChanged ? '지역 비교 자료(region-stats.js)' : ''}${regionChanged && nearbyChanged ? '와 ' : ''}${nearbyChanged ? '세종·경기 인구(nearby-areas.js)' : ''}만 새로 썼습니다.`, ...nearbyLines]);
}

// ── 파일 쓰기 ──
let out = dataSrc
  .replace(rowsMatch[1], () => JSON.stringify(updated))
  .replace(monthMatch[0], `const dongPopulationMonth='${label(month)}';`)
  .replace(/인구 행정안전부 주민등록 인구통계\([^)]*\)/, `인구 행정안전부 주민등록 인구통계(${label(month)}, data.go.kr API 자동 갱신)`);
fs.writeFileSync(DATA, out);

// 시·군 인구(지역 정보 카드·지역 비교)도 같은 달로 맞춘다.
const countyLines = [];
if (fields.male && fields.female) {
  let stats = fs.readFileSync(STATS, 'utf8');
  for (const region of [...new Set(rows.map((r) => r.region))]) {
    const items = rows.filter((r) => r.region === region).map((r) => byCode.get(r.code));
    const male = items.reduce((s, i) => s + toNumber(i[fields.male]), 0);
    const female = items.reduce((s, i) => s + toNumber(i[fields.female]), 0);
    const re = new RegExp(`("${region}": \\{[^\\n]*?"male":)\\d+(,"female":)\\d+`);
    if (re.test(stats)) {
      stats = stats.replace(re, `$1${male}$2${female}`);
      countyLines.push(`  - ${region}: ${(male + female).toLocaleString('ko-KR')}명`);
    }
  }
  fs.writeFileSync(STATS, stats);
} else {
  note('남녀 인구 항목을 찾지 못해 시·군 인구는 그대로 둡니다.');
}

// 휴대폰에서도 새 자료가 보이도록 캐시 버전을 바꾼다.
const version = stamp.replace(/-/g, '').replace(' ', '-').replace(':', '');
fs.writeFileSync(INDEX, fs.readFileSync(INDEX, 'utf8').replace(/\?v=\d{8}-\d{4}/g, `?v=${version}`));

finish('갱신', [
  `- 자료: ${currentMonth} → ${label(month)}`,
  `- 지역 비교 자료(region-stats.js): ${regionChanged ? '갱신' : '그대로'}`,
  ...nearbyLines,
  `- 충북 읍·면·동 인구 합계: ${totalBefore.toLocaleString('ko-KR')} → ${totalAfter.toLocaleString('ko-KR')}명`,
  ...(countyLines.length ? ['- 시·군 인구:', ...countyLines] : []),
]);
