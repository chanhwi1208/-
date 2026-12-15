const $ = selector => document.querySelector(selector);
const days = '일월화수목금토';
const now = new Date();
const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
const day = 86400000;
const iso = offset => new Date(today + offset * day).toISOString().slice(0,10);
function format(date, weekday = false) {
  const d = new Date(date);
  return d.getUTCMonth()+1 + '월 ' + d.getUTCDate() + '일' +
    (weekday ? ' (' + days[d.getUTCDay()] + ')' : '');
}
function countdown(date) {
  const left = (Date.parse(date) - today) / day;
  return left === 0 ? '오늘' : left === 1 ? '내일' : left > 0 ? 'D-' + left : 'D+' + -left;
}
function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem('classflow.' + key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem('classflow.' + key, JSON.stringify(value)); }
  catch { return '브라우저 저장이 차단되어 이번 화면에만 반영됩니다.'; }
  return '저장했습니다.';
}
const added = read('notices', []);
let sharedNotices = null;
const completed = new Set(read('completed', []));
const taskKey = n => JSON.stringify([n.type,n.title,n.date]);
const noticePriority = n => n.date === iso(0) ? (n.type === '시간표변경' ? 2 : 1) : 0;
const periods = Array.from({length:7}, (_, index) => (index + 1) + '교시');
const studySessions = [
  { name:'오자', firstPeriod:8 },
  { name:'야자', firstPeriod:10 },
  { name:'심자', firstPeriod:12 }
];
const studyDays = read('studyDays', {});
const savedSchedule = read('table',null);
let personalSchedule = savedSchedule !== null;
const regularSchedule = savedSchedule ?? timetable.map(row => [...row]);
let showSamples = read('showSamples',false);
const calendar = read('calendar', {});
const photoEvents = read('photoEvents', []);
let editingBasic = false;
let monday = 1 - (now.getDay() || 7);
const dateColumn = date => new Date(date).getUTCDay() - 1;
function regularSlot(date,index) {
  return (personalSchedule || showSamples) ? (regularSchedule[index]?.[dateColumn(date)] ?? '') : '';
}
function slots(date) {
  return periods.map((_, index) => calendar[date]?.[index] ?? regularSlot(date,index));
}
for (const [date, entries] of Object.entries(calendar)) {
  // Older saves captured the entire day. Keep entries that differ from the current template.
  if (Array.isArray(entries) && !entries.includes(null)) {
    calendar[date] = [...periods.map((_,index) =>
      entries[index] === undefined || entries[index] === (regularSchedule[index]?.[dateColumn(date)] ?? '') ? null : entries[index]), null];
  }
}
const initial = samples.map(n => ({
  ...n, sample:true, posted:iso(n.posted), date:n.due == null ? '' : iso(n.due)
}));
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
const assignment = n => ['수행평가','보고서','시험'].includes(n.type);
function card(n, deadline = false) {
  const row = element('div', '', 'row');
  const info = element('div', '');
  const change = n.type === '시간표변경';
  const title = change && n.date ? format(n.date, true) + ' ' + n.title : n.title;
  const details = change ? '' : [n.subject, assignment(n) && n.date &&
    (n.type === '시험' ? '시험일: ' : '제출·평가일: ') + format(n.date,true)].filter(Boolean).join(' · ');
  const category = element('span',n.type,n.type === '일반' ? 'tag gray' : 'tag');
  if (deadline) {
    info.append(element('b',title));
    if (details) info.append(element('small',details));
    if (n.sample) info.append(element('span','예시','sample-badge'));
    row.append(category,info,element('span',countdown(n.date),'pill'),taskButton(n));
    return row;
  }
  const item = element('details','','notice-card');
  const summary = element('summary','','notice-summary');
  const meta = element('div','','notice-meta');
  meta.append(category);
  if (n.sample) meta.append(element('span','예시','sample-badge'));
  if (n.posted) {
    const posted = element('time',format(n.posted),'notice-date');
    posted.dateTime = n.posted;
    meta.append(posted);
  }
  summary.append(meta,element('b',title,'notice-title'));
  if (details) summary.append(element('small',details,'notice-description'));
  item.append(summary,element('p',n.body || '본문이 없어요.','notice-body'));
  return item;
}
function taskButton(task) {
  const key = taskKey(task);
  const button = element('button',completed.has(key) ? '되돌리기' : task.type === '시험' ? '준비 완료' : '제출 완료', 'task-action');
  button.type = 'button';
  button.setAttribute('aria-label', task.title + ' ' + button.textContent);
  button.onclick = () => {
    if (completed.has(key)) completed.delete(key);
    else completed.add(key);
    $('[role=status]').textContent = save('completed', [...completed]);
    render();
  };
  return button;
}
function render() {
  const notices = sharedNotices ?? [...added,...(showSamples ? initial : [])];
  if (sharedNotices === null) {
    const label = showSamples ? '개인 모드 · 예시 표시 중' : '개인 모드';
    $('#class-label').textContent = label;
    $('#class-status').textContent = label;
  }
  const upcoming = [...notices, ...photoEvents].filter(n => n.date >= iso(0)).sort((a,b) => a.date.localeCompare(b.date));
  const allTasks = [...notices,...photoEvents].filter(n => n.date && assignment(n));
  const uniqueTasks = [...new Map(allTasks.map(n => [taskKey(n),n])).values()];
  const tasks = uniqueTasks.filter(n => !completed.has(taskKey(n))).sort((a,b) => a.date.localeCompare(b.date));
  $('#completed').replaceChildren(...uniqueTasks.filter(n => completed.has(taskKey(n))).map(n => card(n,true)));
  $('#notices').replaceChildren(...notices.map(n => card(n)));
  $('#top-notices').replaceChildren(...[...notices].sort((a,b) => noticePriority(b) - noticePriority(a)).slice(0,2).map(n => card(n)));
  if (!notices.length) $('#top-notices').append(element('p','아직 표시할 공지가 없어요.'));
  $('#deadlines').replaceChildren(...tasks.filter(n => n.date >= iso(0)).map(n => card(n,true)));
  $('#overdue').replaceChildren(...tasks.filter(n => n.date < iso(0)).map(n => card(n,true)));
  if (!$('#overdue').children.length) $('#overdue').textContent = '지난 미완료 일정이 없어요.';
  const nextTask = tasks.find(n => n.date >= iso(0) && !n.sample) ?? tasks.find(n => n.date >= iso(0));
  const nextDue = $('#next-due');
  nextDue.replaceChildren();
  if (nextTask) {
    nextDue.append(element('strong',nextTask.title),
      element('span',countdown(nextTask.date) + ' · ' + format(nextTask.date,true),'next-date'));
    if (nextTask.sample) nextDue.append(element('span','예시','sample-badge'));
  } else {
    nextDue.append(element('p','아직 등록한 마감이 없어요.'));
  }
  $('.top-notices').hidden = notices.length === 0;
  $('.top-notices summary').textContent = '주요 공지 · ' + Math.min(notices.length,2) + '건';
  $('#tasks').replaceChildren();
  const groups = [
    ['오늘', task => task.date === iso(0)],
    ['내일', task => task.date === iso(1)],
    ['다가오는 7일', task => task.date > iso(1) && task.date <= iso(7)]
  ];
  for (const [label, includes] of groups) {
    const entries = tasks.filter(includes);
    if (!entries.length) continue;
    const group = element('section','',label === '오늘' ? 'task-group due-today' : 'task-group');
    const list = element('ul','');
    for (const task of entries) {
      const row = element('li','');
      const info = element('div','');
      info.append(element('strong',task.title),element('small',task.type + ' · ' + format(task.date,true)));
      if (task.sample) info.append(element('span','예시','sample-badge'));
      row.append(info,taskButton(task));
      list.append(row);
    }
    group.append(element('h3',label),list);
    $('#tasks').append(group);
  }
  $('.task-panel').hidden = $('#tasks').children.length === 0;
  const changes = upcoming.filter(n => n.type === '시간표변경');
  $('#changes').replaceChildren(...changes.map(n => element('li',(n.sample ? '[예시] ' : '') + format(n.date,true) + ' ' + n.body)));
  $('.change-panel').hidden = changes.length === 0;
  const tomorrow = iso(1);
  const tomorrowLessons = slots(tomorrow).map((name,index) => sampleSlot(tomorrow,index,name)).filter(Boolean);
  $('#tomorrow').hidden = tomorrowLessons.length === 0;
  $('#tomorrow').textContent = '내일 · ' + tomorrowLessons.join(' · ');
  const column = now.getDay()-1;
  const todaysSlots = slots(iso(0));
  $('#lessons').replaceChildren(...todaysSlots.map((value,i) => {
    const line = element('div','');
    line.append(element('b',periods[i]),sampleSlot(iso(0),i,value) || '—');
    return line;
  }));
  if (column < 0 || column > 4) {
    $('#lessons').textContent = '오늘은 수업이 없어요.';
  } else if (!todaysSlots.some(Boolean)) {
    const edit = element('a','시간표 만들기','inline-action');
    edit.href = '#table';
    $('#lessons').replaceChildren(element('p','아직 등록한 수업이 없어요.'),edit);
  }
  const study = $('#today-study');
  study.replaceChildren();
  for (const session of studySessions) {
    if (!studyDays[iso(0)]?.includes(session.name)) continue;
    for (const period of [session.firstPeriod, session.firstPeriod + 1]) {
      const line = element('div', '');
      line.append(element('b', period + '교시'), session.name + ' · 자습 50분 · 휴식 10분');
      study.append(line);
    }
  }
  if (!study.children.length) study.textContent = '오늘 참여하는 자습이 없어요.';
}
$('#today').textContent = format(today,true);
for (const name of new Set([...timetable.flat(),'음악','미술','정보','기타'])) {
  $('select[name=subject]').add(new Option(name));
}
function sampleSlot(date,index,value) {
  return value && !personalSchedule && calendar[date]?.[index] == null ? value + ' (예시)' : value;
}
const sampleSwitch = $('#show-samples');
sampleSwitch.checked = showSamples;
sampleSwitch.onchange = () => {
  if ($('#editor').dataset.dirty && !confirm('저장하지 않은 시간표 변경을 버릴까요?')) {
    sampleSwitch.checked = showSamples;
    return;
  }
  delete $('#editor').dataset.dirty;
  showSamples = sampleSwitch.checked;
  save('showSamples',showSamples);
  renderWeek();
  render();
};

const themeToggle = $('#theme-toggle');
function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed',String(dark));
  themeToggle.textContent = dark ? '라이트 모드' : '다크 모드';
}
applyTheme(read('theme','light') === 'dark');
themeToggle.onclick = () => {
  const dark = document.documentElement.dataset.theme !== 'dark';
  applyTheme(dark);
  save('theme',dark ? 'dark' : 'light');
};

function renderWeek() {
  $('#study').hidden = editingBasic;
  $('#save-week').textContent = editingBasic ? '매주 반복 시간표 저장' : '이 주 시간표 저장';
  $('#week-scope').textContent = (editingBasic ? '저장하면 매주 반복됩니다.' : '변경한 교시는 이 주의 날짜에만 적용됩니다.') +
    (!personalSchedule && showSamples ? ' 기본 과목은 예시입니다.' : '');
  $('#prev-week').disabled = editingBasic;
  $('#next-week').disabled = editingBasic;
  $('#basic-week').textContent = editingBasic ? '날짜별 시간표로 돌아가기' : '반복 기본 시간표 편집';
  $('#week-label').textContent = editingBasic ? '매주 반복' : format(iso(monday)) + ' – ' + format(iso(monday+4));
  const headings = document.querySelectorAll('thead th');
  for (let column = 0; column < 5; column++) {
    headings[column + 1].textContent = editingBasic ? days[column+1] : format(iso(monday+column), true);
  }
  $('#study-days').replaceChildren();
  for (let column = 0; column < 5; column++) {
    const date = iso(monday+column);
    const group = element('fieldset','');
    group.append(element('legend',format(date,true)));
    for (const {name, firstPeriod} of studySessions) {
      const label = element('label','');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'study-' + date;
      checkbox.value = name;
      checkbox.checked = studyDays[date]?.includes(name) ?? false;
      label.append(checkbox, name + ' · ' + firstPeriod + '–' + (firstPeriod+1) + '교시');
      group.append(label);
    }
    $('#study-days').append(group);
  }
  $('tbody').replaceChildren();
  periods.forEach((period, index) => {
    const row = $('tbody').insertRow();
    row.append(element('th', period));
    for (let column = 0; column < 5; column++) {
      const date = iso(monday+column);
      const input = document.createElement('input');
      input.value = (editingBasic ? regularSlot(date,index) : slots(date)[index]) ?? '';
      input.setAttribute('aria-label', format(date,true) + ' ' + period);
      const cell = row.insertCell();
      cell.append(input);
      if (!editingBasic) {
        const marker = element('small','이날만 변경','override-marker');
        const reset = element('button','기본값 복원','reset-slot');
        reset.type = 'button';
        reset.setAttribute('aria-label',format(date,true) + ' ' + period + ' 기본값 복원');
        const updateMarker = () => {
          const changed = input.value.trim() !== regularSlot(date,index);
          marker.hidden = reset.hidden = !changed;
        };
        input.addEventListener('input',updateMarker);
        reset.onclick = () => {
          input.value = regularSlot(date,index);
          input.dispatchEvent(new Event('input',{bubbles:true}));
          input.focus();
        };
        updateMarker();
        cell.append(marker,reset);
      }
    }
  });
}
for (const [id, offset] of [['#prev-week',-7], ['#next-week',7]]) {
  $(id).onclick = () => {
    if ($('#editor').dataset.dirty && !confirm('저장하지 않은 변경 사항을 버리고 이동할까요?')) return;
    delete $('#editor').dataset.dirty;
    monday += offset;
    renderWeek();
  };
}
$('#basic-week').onclick = () => {
  if ($('#editor').dataset.dirty && !confirm('저장하지 않은 변경을 버릴까요?')) return;
  delete $('#editor').dataset.dirty;
  editingBasic = !editingBasic;
  renderWeek();
};
$('#copy-study').onclick = () => {
  for (let column = 0; column < 5; column++) {
    const previous = studyDays[iso(monday+column-7)] ?? [];
    for (const input of document.getElementsByName('study-' + iso(monday+column))) {
      input.checked = previous.includes(input.value);
    }
  }
  $('#editor').dataset.dirty = 'true';
  $('[role=status]').textContent = '지난주 참여일을 복사했어요. 시간표를 저장해 주세요.';
};
$('#editor').oninput = () => { $('#editor').dataset.dirty = 'true'; };
$('#editor').onsubmit = event => {
  event.preventDefault();
  if (editingBasic) {
    personalSchedule = true;
    regularSchedule.splice(0, regularSchedule.length, ...Array.from($('tbody').rows,
      row => Array.from(row.querySelectorAll('input'), input => input.value.trim())));
    delete $('#editor').dataset.dirty;
    const exceptions = save('calendar',calendar);
    const base = save('table',regularSchedule);
    $('[role=status]').textContent = base === exceptions ? base : '일부 시간표 변경을 저장하지 못했어요.';
    renderWeek();
    render();
    return;
  }
  const selections = new FormData(event.currentTarget);
  for (let column = 0; column < 5; column++) {
    studyDays[iso(monday+column)] = selections.getAll('study-' + iso(monday+column));
    const date = iso(monday+column);
    const entries = Array.from($('tbody').rows, row => row.cells[column+1].firstChild.value.trim());
    const overrides = entries.map((value,index) => value === regularSlot(date,index) ? null : value);
    if (overrides.every(value => value === null)) delete calendar[date];
    else calendar[date] = [...overrides,null];
  }
  delete $('#editor').dataset.dirty;
  const calendarResult = save('calendar',calendar);
  const studyResult = save('studyDays',studyDays);
  $('[role=status]').textContent = calendarResult === studyResult ? calendarResult :
    '일부 변경 사항을 브라우저에 저장하지 못했습니다.';
  render();
};
renderWeek();
const form = $('#new');
form.elements.body.oninput = e => e.target.setCustomValidity(e.target.value.trim() ? '' : '내용을 입력하세요.');
form.onsubmit = async event => {
  event.preventDefault();
  const notice = {...Object.fromEntries(new FormData(form)), posted:iso(0)};
  let result;
  if (sharedNotices !== null) {
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      await publishSharedNotice(notice);
      result = '학급 게시판에 등록했습니다.';
    } catch {
      $('[role=status]').textContent = '공유 공지를 등록하지 못했습니다. 다시 시도해 주세요.';
      return;
    } finally {
      button.disabled = false;
    }
  } else {
    added.unshift(notice);
    result = save('notices',added);
  }
  form.reset();
  render();
  history.pushState(null,'','#list');
  show();
  $('[role=status]').textContent = result;
};

const links = [...document.querySelectorAll('nav a')];
for (const action of document.querySelectorAll('[data-open-panel]')) {
  action.addEventListener('click', () => {
    document.getElementById(action.dataset.openPanel).open = true;
  });
}
function show() {
  const active = links.find(a => a.hash === (location.hash === '#new' ? '#list' : location.hash)) || links[0];
  const page = location.hash === '#new' ? 'new' : active.hash.slice(1);
  for (const link of links) {
    if (link === active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  for (const section of document.querySelectorAll('main > section')) {
    section.hidden = section.id !== (['new','list'].includes(page) ? 'board' : page);
  }
  $('#board').dataset.page = page;
  $('#list').hidden = page === 'new';
  form.hidden = page !== 'new';
  document.title = active.textContent + ' · ClassFlow';
  window.scrollTo(0,0);
  if (page === 'new') form.elements.title.focus({preventScroll:true});
}
window.addEventListener('hashchange', () => {
  $('[role=status]').textContent = '';
  show();
});
render();
show();

const profileForm = $('#profile-form');
function displayProfile(profile) {
  if (!profile) return;
  for (const key of ['grade', 'room', 'number', 'name']) {
    profileForm.elements[key].value = profile[key];
  }
  $('#edit-profile').textContent = profile.grade + '학년 ' + profile.room + '반 · ' + profile.name;
}
displayProfile(read('profile', null));
$('#edit-profile').onclick = () => $('#profile').showModal();
$('#close-profile').onclick = () => $('#profile').close();
profileForm.onsubmit = event => {
  event.preventDefault();
  const profile = Object.fromEntries(new FormData(profileForm));
  profile.name = profile.name.trim();
  const result = save('profile', profile);
  displayProfile(profile);
  $('#profile').close();
  $('[role=status]').textContent = result;
};
