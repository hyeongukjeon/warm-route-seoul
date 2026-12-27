import type { Shelter } from './core/hours.ts'
import type { Place } from './protocol.ts'

export type Lang = 'ko' | 'en'

const DONG: Record<string, string> = {
  청운효자동: 'Cheongunhyoja-dong', 사직동: 'Sajik-dong', 삼청동: 'Samcheong-dong', 부암동: 'Buam-dong',
  평창동: 'Pyeongchang-dong', 무악동: 'Muak-dong', 교남동: 'Gyonam-dong', 가회동: 'Gahoe-dong',
  종로1234가동: 'Jongno 1–4-ga-dong', 종로56가동: 'Jongno 5–6-ga-dong', 이화동: 'Ihwa-dong', 혜화동: 'Hyehwa-dong',
  창신1동: 'Changsin 1-dong', 창신2동: 'Changsin 2-dong', 창신3동: 'Changsin 3-dong',
  숭인1동: 'Sungin 1-dong', 숭인2동: 'Sungin 2-dong',
}
const dong = (name: string) => DONG[name.replace('주민센터', '')]

const KIND_EN: Record<string, string> = {
  bank: 'Bank branch', post: 'Post office', office: 'Public office', culture: 'Community facility', religious: 'Religious building',
  store: 'Shop', station: 'Station', medical: 'Clinic', workers: 'Rest stop for mobile workers', members: 'Members-only facility', other: 'Shelter',
}
const KIND_KO: Record<string, string> = {
  bank: '금융기관', post: '우체국', office: '공공청사', culture: '복지·문화·체육시설', religious: '종교시설',
  store: '판매·서비스시설', station: '철도역', medical: '의료시설', workers: '이동노동자 쉼터', members: '회원 이용시설', other: '기타 시설',
}

/** The city file runs names together. Spaces make them readable: "하나은행안국동지점" becomes "하나은행 안국동지점". */
export const spaced = (name: string) =>
  name
    .replace(/(농협은행|은행|농협|수협|새마을금고|PLUS)(?=[가-힣A-Z0-9])/g, '$1 ')
    .replace(/(?<=\S)(새마을금고|주민센터|우체국|이동노동자쉼터)/g, ' $1')

/** English names say what a place is. Company names stay out of the English screens. */
export function shelterName(s: Shelter, lang: Lang): string {
  if (lang === 'ko') return spaced(s.name)
  if (s.kind === 'office' && dong(s.name)) return `${dong(s.name)} community center`
  if (s.name === '종로구청사') return 'Jongno district office'
  if (s.name.includes('주민센터')) return 'Community center'
  if (s.name.includes('구청')) return 'District office'
  if (s.name.includes('보건소')) return 'Health center'
  if (s.name.includes('복지관')) return 'Welfare center'
  if (s.name.includes('독서실')) return 'Reading room'
  if (s.name.includes('도서관')) return 'Library'
  if (s.name.includes('체육') || s.name.includes('생활관') || s.name.includes('구민회관')) return 'Sports center'
  return KIND_EN[s.kind] ?? 'Shelter'
}

/** The second line: enough to find the door. */
export function shelterDetail(s: Shelter, lang: Lang): string {
  if (lang === 'ko') return `${KIND_KO[s.kind] ?? ''}, ${s.addr}`
  return s.kind === 'bank' ? s.addr : `${s.name}, ${s.addr}`
}

/** The address alone, for someone who already lives in the district. */
export const shelterDoor = (s: Shelter, lang: Lang) => (lang === 'ko' ? s.addr.replace(`${s.gu} `, '') : shelterDetail(s, lang))

export function placeName(p: Place, lang: Lang): string {
  if (lang === 'ko') return p.name
  if (p.en) return p.en
  if (p.group === 'office' && dong(p.name)) return `${dong(p.name)} community center`
  if (p.group === 'office') return 'Jongno district office'
  return `Senior center (${p.name})`
}

export const clock = (minute: number) => {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** The way a person says a time. The spaces do not break, so "3시" and "14분" stay together. */
export function spoken(minute: number, lang: Lang): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (lang === 'en') {
    if (!rest && h % 12 === 0) return h ? 'noon' : 'midnight'
    return `${h % 12 || 12}:${String(rest).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`
  }
  const part = h === 0 ? '밤' : h === 12 ? '낮' : h < 12 ? '오전' : '오후'
  return `${part}\u00a0${h % 12 || 12}시${rest ? `\u00a0${rest}분` : ''}`
}

/** 107 -> "1시간 47분", "1 hour 47 minutes" */
export function duration(min: number, lang: Lang): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  const part = (n: number, ko: string, en: string) => (n ? (lang === 'ko' ? `${n}${ko}` : `${n} ${en}${n === 1 ? '' : 's'}`) : '')
  return [part(h, '시간', 'hour'), part(m, '분', 'minute')].filter(Boolean).join(' ')
}

const num = (n: number) => Math.round(n).toLocaleString('en-US')

const ko = {
  title: '따뜻한 길 서울',
  nav: { label: '화면', walk: '길 찾기', gaps: '공백 지도' },
  other: 'English',
  first: '아주 추운 날은 나가지 않는 것이 먼저입니다. 응급 상황이면 119에 전화하세요.',
  // the sentence
  s1: ['', '에서'], s2: ['', '까지,'], s3: ['', ''], s4: ['', '에 나서서'], s5: ['밖에 이어서 ', '까지만'],
  from: '출발지', to: '목적지', date: '날짜', time: '출발 시각', limit: '밖에 이어서 걷는 거리',
  m: (n: number) => `${num(n)}m`,
  day: (d: Date) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(d),
  holiday: '공휴일',
  advisory: '한파특보가 내려진 날',
  advisoryHint: '켜면 특보 때만 문을 여는 시간도 넣어 계산합니다.',
  sample: '예시로 넣어 둔 길입니다. 밑줄 친 곳을 눌러 바꾸세요.',
  loading: '쉼터와 길을 불러오는 중입니다.',
  // the answer
  better: (a: string, b: string) => `밖에 가장 길게 걷는 구간이 ${a}에서 ${b}로 줄어듭니다.`,
  over: (limit: string, b: string) => `${limit} 안으로는 길이 없습니다. 가장 많이 줄여도 ${b}입니다.`,
  none: (a: string) => `이 시각에는 바깥 구간을 줄일 길이 없습니다. 밖에 이어서 ${a}를 걷게 됩니다.`,
  already: (a: string) => `가장 짧은 길로 가도 밖에 이어서 걷는 거리는 ${a}입니다.`,
  cost: (extra: string, min: number, stops: number) => `${extra} 더 걸어 모두 ${min}분, 쉼터 ${stops}곳을 지납니다.`,
  costSame: (min: number, stops: number) => `모두 ${min}분, 쉼터 ${stops}곳을 지납니다.`,
  tryTime: (t: string, b: string) => `${t}에 나서면 ${b}`,
  later: (t: string, b: string) => `${t}에 나서면 ${b}로 늘어납니다.`,
  laterNone: (t: string) => `${t}부터는 줄일 길이 없습니다.`,
  noneToday: '이날은 어느 시각에 나서도 줄일 길이 없습니다. 다른 날이나 다른 이동 방법을 생각해 보세요.',
  // strips
  compare: '두 길 비교',
  shortest: '가장 짧은 길', warm: '따뜻한 길',
  longest: '밖에 가장 길게',
  walk: (m: string, min: number) => `${m}, ${min}분`,
  outside: '바깥', overLimit: '정한 거리를 넘는 바깥 구간', shelter: '쉼터', indoor: '실내 통로',
  noWarm: '바깥 구간을 더 줄일 길이 없습니다.',
  // departure strip
  when: '언제 나서면 좋을까요',
  whenHint: '높을수록 밖에 오래 이어서 걷습니다. 끌어서 출발 시각을 바꿔 보세요.',
  within: (l: string) => `${l} 안`,
  noRoute: '줄일 길 없음',
  table: '표로 보기', tTime: '출발', tLongest: '밖에 가장 길게', tTotal: '모두 걷는 거리',
  slot: (t: string, v: string) => `${t} 출발, ${v}`,
  // stops
  stops: '지나는 쉼터',
  start: '출발', arrive: '도착',
  arriveAt: (t: string) => `${t} 도착`, closesAt: (t: string) => `${t}에 닫음`, always: '밤새 엶',
  remark: '비고', reported: '구청 공지에 맞춰 고친 시간',
  before: '공개된 운영시간으로 계산했고 현장은 확인하지 않았습니다. 나서기 전에 전화로 확인하세요. 쉼터 표시는 가까운 보행로 지점이라 실제 출입구와 다를 수 있습니다.',
  live: { same: '서버에 있는 운영시간과 방금 대조했고, 위 쉼터의 시간이 모두 같습니다.', differs: (n: string) => `서버 자료와 시간이 다른 쉼터가 있습니다: ${n}. 나서기 전에 꼭 확인하세요.`, offline: (d: string) => `서버에 연결되지 않아 ${d}에 받은 사본으로 계산했습니다. 오늘 자료가 아닐 수 있습니다.` },
  // map
  map: '지도', mapFail: '지도를 불러오지 못했습니다. 길 비교와 쉼터 목록은 그대로 쓸 수 있습니다.',
  pickOn: (what: string) => `지도에서 ${what}를 누르세요.`, cancel: '그만두기',
  // picker
  pick: { from: '어디에서 나서나요', to: '어디로 가나요' }, search: '이름으로 찾기', onMap: '지도에서 직접 찍기',
  groups: { sample: '예시', station: '지하철역', office: '주민센터와 구청', senior: '경로당', point: '' },
  point: '지도에서 찍은 곳', close: '닫기', nothing: '맞는 곳이 없습니다. 지도에서 직접 찍을 수 있습니다.',
  // settings
  more: '걷는 속도와 쉬는 시간', speed: '걷는 속도', rest: '쉼터마다 쉬는 시간',
  speeds: { 0.5: '천천히 (초속 0.5m)', 0.7: '어르신 걸음 (초속 0.7m)', 0.9: '보통보다 느리게 (초속 0.9m)', 1.1: '보통 (초속 1.1m)' } as Record<number, string>,
  rests: { 0: '들르기만', 5: '5분', 10: '10분' } as Record<number, string>,
  // problems
  problems: {
    far: '이 앱은 아직 종로구 안에서만 길을 찾습니다. 종로구 안의 다른 곳을 골라 주세요.',
    same: '출발지와 목적지가 같습니다. 둘 중 하나를 바꿔 주세요.',
    error: '길을 계산하지 못했습니다. 출발지나 목적지를 바꿔 보세요.',
    load: '자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로 고쳐 주세요.',
  },
  // weather
  weather: (t: string, f: string) => `지금 종로는 ${t}, 체감 ${f}입니다.`,
  weatherPlain: (t: string) => `지금 종로는 ${t}입니다.`,
  // footer
  data: (d: string) => `쉼터 자료는 ${d}에 서울시에서 받았습니다. 보행로는 2020년 기준입니다.`,
  // sending the walk to a parent
  send: {
    open: '부모님께 보내기',
    names: '부모님이 알아볼 이름으로 바꿔 보세요.',
    fromHint: '예: 집', toHint: '예: 한의원',
    language: '받는 화면의 언어',
    share: '메시지로 보내기', copy: '링크 복사', print: '한 장으로 인쇄',
    copied: '링크를 복사했습니다. 메시지에 붙여 넣으세요.',
    copyFail: '자동으로 복사하지 못했습니다. 아래 주소를 길게 눌러 복사하세요.',
    link: '보낼 주소',
    privacy: '출발지와 목적지는 링크 안에만 들어 있고 서버에는 남지 않습니다. 링크가 있으면 누구나 볼 수 있으니 받을 분께만 보내세요.',
    over: (limit: string, b: string) => `정한 ${limit}를 넘는 길입니다. 밖에 이어서 ${b}를 걷습니다.`,
    preview: '받는 화면',
  },
  // the large screen the parent sees. Short sentences, one thing each.
  letter: {
    page: (to: string) => `${to || '목적지'} 가는 길`,
    relative: ['오늘', '내일', '모레'],
    date: (d: Date) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(d),
    day: (d: Date) => new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' }).format(d),
    leave: (t: string) => `${t}에 나서세요`,
    takes: (from: string, to: string, min: number) => `${from && `${from}에서 `}${to || '목적지'}까지 ${duration(min, 'ko')}쯤 걸립니다.`,
    latest: (t: string) => `늦어도 ${t}에는 나서세요.`,
    exact: (t: string) => `${t}보다 늦지 않게 나서세요.`,
    shuts: (name: string, t: string) => `더 늦으면 ${name} 문이 ${t}에 닫혀 쉴 수 없습니다.`,
    early: (name: string, t: string) => `너무 일찍 나서지 마세요. ${name} 문은 ${t}에 열립니다.`,
    onlyAdvisory: '한파특보가 내려진 날에만 문을 여는 곳이 있습니다. 특보가 없는 날이면 보낸 가족에게 먼저 물어보세요.',
    walk: (min: number) => `${min}분 걷기`,
    about: (t: string) => `${t}쯤`,
    rest: (min: number, t: string) => `들어가서 ${min}분 쉬고 ${t}에 다시 나서세요.`,
    pass: '들어가서 쉴 수 있는 곳입니다.',
    closes: (t: string) => `${t}에 문을 닫습니다.`,
    arrive: (to: string) => `${to || '목적지'} 도착`,
    map: '지도로 보기',
    care: ['문이 닫혀 있으면 밖에서 기다리지 말고 보낸 가족에게 전화하세요.', '아주 추운 날은 나가지 않는 것이 먼저입니다.', '응급 상황이면 119에 전화하세요.'],
    basis: (d: string) => `${d}에 받은 서울시 운영시간으로 계산했습니다. 현장은 확인하지 않았습니다.`,
    offline: '서버에 연결되지 않아 오늘 자료가 아닐 수 있습니다.',
    late: (t: string) => `${t}까지는 나서야 하는 길입니다. 아직 안 나섰으면 아래를 누르세요.`,
    again: '지금 시각으로 다시 찾기',
    againOver: (min: number) => `지금 나서면 쉬지 않고 ${min}분을 걷는 곳이 있습니다. 보낸 가족과 먼저 통화하세요.`,
    past: '이미 지난 길입니다',
    pastAsk: '보낸 가족에게 새 길을 보내 달라고 하세요.',
    changed: '보낸 뒤에 문 여는 시간이 바뀌어 길이 달라졌습니다. 보낸 가족과 통화하고 나서세요.',
    differs: (n: string) => `${n} 문 여는 시간이 바뀌었을 수 있습니다. 보낸 가족과 통화하고 나서세요.`,
    broken: '링크가 잘렸거나 잘못되었습니다. 보낸 가족에게 다시 보내 달라고 하세요.',
    fail: '길을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.',
    loading: '길을 불러오는 중입니다.',
    shareText: (to: string, t: string) => `${to || '목적지'} 가는 길이에요. ${t}에 나서세요.`,
  },
  // the gap map
  gap: {
    title: '쉼터 공백 지도',
    s1: ['', ''], s2: ['', '에'], s3: ['', '에서'],
    area: '지역', city: '서울 전체',
    head: (p: string) => `길의 ${p}는 걸어서 400m 안에 열린 쉼터가 없습니다.`,
    headAll: '걸어서 400m 안에 열린 쉼터가 있는 길이 없습니다.',
    open: (n: number) => (n ? `누구나 들어갈 수 있는 쉼터 ${num(n)}곳이 열려 있습니다.` : '누구나 들어갈 수 있는 쉼터 가운데 열린 곳이 없습니다.'),
    play: '하루 돌려 보기', pause: '멈추기',
    map: '열린 쉼터가 가까운 길과 없는 길을 보여 주는 지도',
    near: '400m 안에 열린 쉼터가 있는 길', none: '없는 길',
    tap: '지도를 누르면 그 자리의 쉼터를 볼 수 있습니다.',
    strip: '하루 동안의 변화', stripHint: '노란 부분이 열린 쉼터가 가까운 길의 비율입니다. 끌어서 시각을 바꿔 보세요.',
    slot: (t: string, p: string) => `${t}, 열린 쉼터가 가까운 길 ${p}`,
    lit: '가까운 길',
    spot: (dong: string) => `${dong}, 누른 자리`,
    noStreet: '누른 자리에는 자료에 있는 길이 없습니다.',
    noneAround: '걸어서 400m 안에 쉼터가 없습니다. 어느 시각이든 마찬가지입니다.',
    until: (t: string) => `지금 열림, ${t}에 닫음`, allDay: '지금 열림, 밤새 엶',
    opens: (d: string, t: string) => `지금 닫힘, ${d} ${t}에 엶`, shut: '지금 닫힘, 일주일 안에 여는 날이 없음',
    gus: '구마다 비는 길', dongs: (g: string) => `${g}에서 동마다 비는 길`,
    gusHint: '숫자는 열린 쉼터가 가까이 없는 길의 비율입니다. 구를 누르면 동까지 볼 수 있습니다.',
    dongsHint: '숫자는 열린 쉼터가 가까이 없는 길의 비율입니다. 길이 2km보다 짧은 동은 뺐습니다.',
    all: '나머지도 보기', back: '서울 전체로',
    more: '한 곳만 더 열면',
    moreHint: '이 시각에 닫혀 있는 관공서와 도서관, 체육관, 복지관 가운데, 열었을 때 빈 길이 가장 많이 줄어드는 곳입니다. 실제로 열 수 있는지는 확인하지 않았습니다.',
    gain: (km: string) => `빈 길 ${km}가 줄어듭니다`,
    noMore: '이 시각에 새로 열어서 빈 길을 줄일 수 있는 공공시설이 없습니다.',
    how: '어떻게 계산했나요',
    howText: [
      '서울시 도보 네트워크의 바깥 길을 100m 칸으로 나누고, 칸마다 길을 따라 걸어서 400m 안에 쉼터가 있는지 쟀습니다. 직선거리가 아닙니다. 산자락과 공원 안의 길도 들어 있습니다.',
      '경로당처럼 회원만 쓰는 765곳과 자료만으로 판단할 수 없는 4곳, 자료에 있는 길에서 80m 넘게 떨어진 7곳은 세지 않았습니다.',
      '운영시간은 서울시 자료의 요일별 시간과 비고를 하나씩 읽어 정리했습니다. 공휴일에 연다고 적혀 있지 않으면 닫힌 것으로 보았습니다. 전화나 방문으로 확인하지는 않았습니다.',
    ],
    live: {
      same: '서버에 있는 운영시간으로도 열린 쉼터가 똑같습니다.',
      differs: (n: number) => `서버 자료와 쉼터 ${num(n)}곳이 달라, 이 시각은 서버 자료로 다시 그렸습니다.`,
      offline: (d: string) => `서버에 연결되지 않아 ${d}에 받은 사본으로 그렸습니다.`,
    },
    loading: '서울 전체 쉼터와 길을 불러오는 중입니다.',
    mapFail: '지도를 불러오지 못했습니다. 아래 표는 그대로 쓸 수 있습니다.',
  },
  sources: '자료 출처', shelterSource: '서울시 한파쉼터', walkSource: '서울시 도보 네트워크', weatherSource: '날씨 Open-Meteo', osm: '지도와 역 OpenStreetMap',
}

const en: typeof ko = {
  title: 'Warm Route Seoul',
  nav: { label: 'Pages', walk: 'Plan a walk', gaps: 'Gap map' },
  other: '한국어',
  first: 'On the coldest days, staying in comes first. In an emergency, call 119.',
  s1: ['From ', ''], s2: ['to ', ','], s3: ['on ', ''], s4: ['at ', ','], s5: ['with at most ', ' outside at a stretch'],
  from: 'Start', to: 'Destination', date: 'Date', time: 'Departure time', limit: 'Longest stretch outside',
  m: (n) => `${num(n)} m`,
  day: (d) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(d),
  holiday: 'public holiday',
  advisory: 'A cold-wave advisory is in force',
  advisoryHint: 'Adds the hours when shelters open only during an advisory.',
  sample: 'This is an example. Tap anything underlined to change it.',
  loading: 'Loading shelters and streets.',
  better: (a, b) => `The longest stretch outside drops from ${a} to ${b}.`,
  over: (limit, b) => `No route stays within ${limit}. The best one still has ${b} outside.`,
  none: (a) => `Nothing shortens the time outside at this hour. You would walk ${a} without a break.`,
  already: (a) => `Even the shortest walk has only ${a} outside at a stretch.`,
  cost: (extra, min, stops) => `${extra} more to walk, ${min} min in all, past ${stops} ${stops === 1 ? 'shelter' : 'shelters'}.`,
  costSame: (min, stops) => `${min} min in all, past ${stops} ${stops === 1 ? 'shelter' : 'shelters'}.`,
  tryTime: (t, b) => `Leave at ${t} for ${b}`,
  later: (t, b) => `Leave at ${t} and it grows to ${b}.`,
  laterNone: (t) => `From ${t} on, nothing helps.`,
  noneToday: 'No departure time helps on this day. Consider another day or another way to travel.',
  compare: 'Two ways to walk it',
  shortest: 'Shortest walk', warm: 'Warm route',
  longest: 'Longest outside',
  walk: (m, min) => `${m}, ${min} min`,
  outside: 'Outside', overLimit: 'Outside, over your limit', shelter: 'Shelter', indoor: 'Indoor passage',
  noWarm: 'Nothing shortens the time outside any further.',
  when: 'When to leave',
  whenHint: 'Higher means longer outside without a break. Drag to change the departure time.',
  within: (l) => `within ${l}`,
  noRoute: 'nothing helps',
  table: 'Show as a table', tTime: 'Leave', tLongest: 'Longest outside', tTotal: 'Total walk',
  slot: (t, v) => `Leave ${t}, ${v}`,
  stops: 'Shelters on the way',
  start: 'Leave', arrive: 'Arrive',
  arriveAt: (t) => `arrive ${t}`, closesAt: (t) => `closes ${t}`, always: 'open all night',
  remark: 'City note (Korean)', reported: 'Hours corrected from a district notice',
  before: 'Based on published opening hours; nobody visited these places for this app. Call before you go. Shelter marks sit on the nearest point of the walking network, not on the door.',
  live: { same: 'Checked against the server just now: the hours above match.', differs: (n) => `The server has different hours for ${n}. Check before you go.`, offline: (d) => `The server did not answer, so this uses the copy received on ${d}. It may not be today’s data.` },
  map: 'Map', mapFail: 'The map did not load. The comparison and the shelter list still work.',
  pickOn: (what) => `Tap the map to set the ${what.toLowerCase()}.`, cancel: 'Cancel',
  pick: { from: 'Where does the walk start?', to: 'Where does it end?' }, search: 'Search by name', onMap: 'Pick on the map',
  groups: { sample: 'Example', station: 'Subway stations', office: 'Community centers', senior: 'Senior centers', point: '' },
  point: 'Point on the map', close: 'Close', nothing: 'Nothing matches. You can pick the spot on the map.',
  more: 'Walking speed and rests', speed: 'Walking speed', rest: 'Rest in each shelter',
  speeds: { 0.5: 'Slow (0.5 m/s)', 0.7: 'Older adult (0.7 m/s)', 0.9: 'Unhurried (0.9 m/s)', 1.1: 'Average (1.1 m/s)' },
  rests: { 0: 'Just pass by', 5: '5 min', 10: '10 min' },
  problems: {
    far: 'Routes only cover Jongno district so far. Choose another place inside Jongno.',
    same: 'The start and the destination are the same. Change one of them.',
    error: 'The route could not be worked out. Try another start or destination.',
    load: 'The data did not load. Check your connection and reload the page.',
  },
  weather: (t, f) => `Jongno is at ${t} now and feels like ${f}.`,
  weatherPlain: (t) => `Jongno is at ${t} now.`,
  data: (d) => `Shelter data received from the city on ${d}. The walking network dates from 2020.`,
  send: {
    open: 'Send to my parent',
    names: 'Use names your parent will recognise.',
    fromHint: 'e.g. Home', toHint: 'e.g. Clinic',
    language: 'Language they will read',
    share: 'Send as a message', copy: 'Copy the link', print: 'Print one page',
    copied: 'Link copied. Paste it into a message.',
    copyFail: 'The link could not be copied for you. Press and hold the address below to copy it.',
    link: 'Address to send',
    privacy: 'The start and the destination travel only inside the link; the server keeps nothing. Anyone with the link can read it, so send it only to the person it is for.',
    over: (limit, b) => `This walk goes over your ${limit}: it has ${b} outside at a stretch.`,
    preview: 'What they will see',
  },
  letter: {
    page: (to) => `The way to ${to || 'your destination'}`,
    relative: ['Today,', 'Tomorrow,'],
    date: (d) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(d),
    day: (d) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(d),
    leave: (t) => `Leave at ${t}`,
    takes: (from, to, min) => `${from ? `From ${from} to` : 'To'} ${to || 'your destination'}, about ${duration(min, 'en')}.`,
    latest: (t) => `Leave by ${t} at the latest.`,
    exact: (t) => `Leave no later than ${t}.`,
    shuts: (name, t) => `${name} closes at ${t}, so any later and you could not rest there.`,
    early: (name, t) => `Do not leave early. ${name} opens at ${t}.`,
    onlyAdvisory: 'One of these doors opens only on days with a cold-wave advisory. If there is none, ask the person who sent this first.',
    walk: (min) => `Walk ${min} ${min === 1 ? 'minute' : 'minutes'}`,
    about: (t) => `About ${t}`,
    rest: (min, t) => `Go in, rest ${min} minutes, and leave at ${t}.`,
    pass: 'You can go in and rest here.',
    closes: (t) => `Closes at ${t}.`,
    arrive: (to) => `Arrive at ${to || 'your destination'}`,
    map: 'Show the map',
    care: ['If a door is shut, do not wait outside. Call the person who sent this.', 'On the coldest days, staying in comes first.', 'In an emergency, call 119.'],
    basis: (d) => `Based on the city’s opening hours as of ${d}. Nobody visited these places for this app.`,
    offline: 'The server did not answer, so this may not be today’s data.',
    late: (t) => `This walk had to start by ${t}. If you have not left yet, press the button below.`,
    again: 'Find it again from now',
    againOver: (min) => `If you leave now, one part is ${min} minutes of walking without a rest. Call the person who sent this first.`,
    past: 'This walk is over',
    pastAsk: 'Ask the person who sent it for a new one.',
    changed: 'Opening hours have changed since this was sent, so the way is different. Call the person who sent it before you leave.',
    differs: (n) => `Opening hours at ${n} may have changed. Call the person who sent this before you leave.`,
    broken: 'This link is cut short or damaged. Ask the person who sent it to send it again.',
    fail: 'The way did not load. Check the internet connection and open the link again.',
    loading: 'Loading the way.',
    shareText: (to, t) => `Here is the way to ${to || 'your destination'}. Leave at ${t}.`,
  },
  gap: {
    title: 'Shelter gap map',
    s1: ['On ', ''], s2: ['at ', ','], s3: ['in ', ''],
    area: 'Area', city: 'all of Seoul',
    head: (p) => `${p} of the streets have no open shelter within a 400 m walk.`,
    headAll: 'No street has an open shelter within a 400 m walk.',
    open: (n) => (n ? `${num(n)} ${n === 1 ? 'shelter that anyone may enter is' : 'shelters that anyone may enter are'} open.` : 'No shelter that anyone may enter is open.'),
    play: 'Play the day', pause: 'Pause',
    map: 'Map of the streets with and without an open shelter nearby',
    near: 'Street with an open shelter within 400 m', none: 'Street without one',
    tap: 'Tap the map to see the shelters around that spot.',
    strip: 'Through the day', stripHint: 'The yellow part is the share of streets with an open shelter nearby. Drag to change the time.',
    slot: (t, p) => `${t}, ${p} of streets have an open shelter nearby`,
    lit: 'nearby',
    spot: (dong) => `${dong}, the spot you tapped`,
    noStreet: 'There is no street in the data at that spot.',
    noneAround: 'There is no shelter within a 400 m walk, at any hour.',
    until: (t) => `Open now, closes at ${t}`, allDay: 'Open now, all night',
    opens: (d, t) => `Closed now, opens ${d} at ${t}`, shut: 'Closed now, and for the next seven days',
    gus: 'Gaps by district', dongs: (g) => `Gaps by neighborhood in ${g}`,
    gusHint: 'The number is the share of streets with no open shelter nearby. Choose a district to see its neighborhoods.',
    dongsHint: 'The number is the share of streets with no open shelter nearby. Neighborhoods with less than 2 km of streets are left out.',
    all: 'Show the rest', back: 'Back to all of Seoul',
    more: 'If one more door were open',
    moreHint: 'Of the public offices, libraries, sports centers and welfare centers closed at this time, these would shrink the gap most. Whether they could really open was not checked.',
    gain: (km) => `${km} less street without a shelter`,
    noMore: 'At this time no closed public place would shrink the gap by opening.',
    how: 'How this was worked out',
    howText: [
      'The outdoor streets of Seoul’s walking network are cut into 100 m squares. For each square, the distance to a shelter is measured along the streets, not in a straight line. Paths in parks and on hillsides are included.',
      '765 members-only places, such as clubs for seniors, 4 places the data leaves unclear and 7 more than 80 m from any street in the data are not counted.',
      'Opening hours come from the city’s timetable and its free-text remarks, read one by one. A place counts as closed on a public holiday unless the data says it opens. Nobody phoned or visited these places.',
    ],
    live: {
      same: 'The hours on the server give exactly the same open shelters.',
      differs: (n) => `${num(n)} shelters differ from the server’s data, so this time is drawn from the server’s data.`,
      offline: (d) => `The server did not answer, so this is drawn from the copy received on ${d}.`,
    },
    loading: 'Loading the shelters and streets of all Seoul.',
    mapFail: 'The map did not load. The tables below still work.',
  },
  sources: 'Sources', shelterSource: 'Seoul cold-wave shelters', walkSource: 'Seoul walking network', weatherSource: 'Weather by Open-Meteo', osm: 'Map and stations by OpenStreetMap',
}

export const words = { ko, en }
export type Words = typeof ko
