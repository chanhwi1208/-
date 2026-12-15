// 날짜는 오늘을 기준으로 이동해 시연 때마다 같은 D-day를 보여 준다.
const samples = [
  { type:'수행평가', title:'과학 탐구 활동 안내', subject:'과학', body:'과학 탐구 활동', posted:-5, due:3 },
  { type:'보고서', title:'사회 보고서 제출', subject:'사회', body:'사회 보고서 제출', posted:-6, due:7 },
  { type:'시간표변경', title:'시간표 변경', subject:'과학', body:'3교시 과학 → 자율활동', posted:-7, due:2 },
  { type:'일반', title:'체육 준비물 안내', subject:'체육', body:'체육복과 운동화를 준비하세요.', posted:-8 },
  { type:'수행평가', title:'영어 말하기 평가', subject:'영어', body:'영어 말하기 평가', posted:-9, due:11 }
];

const timetable = [
  ['국어','수학','영어','국어','체육'],
  ['수학','영어','국어','수학','과학'],
  ['과학','사회','수학','영어','국어'],
  ['영어','과학','사회','사회','수학'],
  ['사회','국어','체육','과학','영어']
];
