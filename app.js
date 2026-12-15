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
  return left === 0 ? 'D-Day' : 'D-' + left;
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
const periods = Array.from({length:7}, (_, index) => (index + 1) + '교시');
const studySessions = [
  { name:'오자', firstPeriod:8 },
  { name:'야자', firstPeriod:10 },
  { name:'심자', firstPeriod:12 }
];
const studyDays = read('studyDays', {});
const regularSchedule = read('table', timetable);
const calendar = read('calendar', {});
const photoEvents = read('photoEvents', []);
let monday = 1 - (now.getDay() || 7);
const dateColumn = date => new Date(date).getUTCDay() - 1;
function slots(date) {
  return calendar[date]?.slice(0, periods.length) ?? periods.map((_, index) => regularSchedule[index]?.[dateColumn(date)] ?? '');
}
const initial = samples.map(n => ({
  ...n, posted:iso(n.posted), date:n.due == null ? '' : iso(n.due)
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
  const details = change ? n.body : [n.subject, assignment(n) && n.date && '마감일: ' + format(n.date)].filter(Boolean).join('  |  ');
  info.append(element('b',title), element('small',details));
  row.append(element('span',n.type,n.type === '일반' ? 'tag gray' : 'tag'), info,
    deadline ? element('span',countdown(n.date),'pill') : element('small',format(n.posted)));
  if (deadline) return row;
  const item = element('details','');
  const summary = element('summary','');
  summary.append(row);
  item.append(summary,element('p',n.body));
  return item;
}
function render() {
  const notices = [...added,...initial];
  const upcoming = [...notices, ...photoEvents].filter(n => n.date >= iso(0)).sort((a,b) => a.date.localeCompare(b.date));
  const tasks = upcoming.filter(assignment);
  $('#notices').replaceChildren(...notices.map(n => card(n)));
  $('#top-notices').replaceChildren(...notices.slice(0,3).map(n => card(n)));
  $('#deadlines').replaceChildren(...tasks.map(n => card(n,true)));
  $('#tasks').replaceChildren(...tasks.filter(n => n.date <= iso(7)).map(n => {
    const li = element('li','[' + n.type + '] ' + n.title);
    li.append(element('span',countdown(n.date),'pill'));
    return li;
  }));
  if (!$('#tasks').children.length) $('#tasks').textContent = '7일 이내 일정이 없습니다.';
  const changes = upcoming.filter(n => n.type === '시간표변경');
  $('#changes').replaceChildren(...changes.map(n => element('li',format(n.date,true) + ' ' + n.body)));
  if (!changes.length) $('#changes').textContent = '예정된 변경이 없습니다.';
  const column = now.getDay()-1;
  $('#lessons').replaceChildren(...slots(iso(0)).map((value,i) => {
    const line = element('div','');
    line.append(element('b',periods[i]),value || '—');
    return line;
  }));
  if (column < 0 || column > 4) $('#lessons').textContent = '오늘은 수업이 없습니다.';
  for (const session of studySessions) {
    if (!studyDays[iso(0)]?.includes(session.name)) continue;
    for (const period of [session.firstPeriod, session.firstPeriod + 1]) {
      const line = element('div', '');
      line.append(element('b', period + '교시'), session.name + ' · 자습 50분 · 휴식 10분');
      $('#lessons').append(line);
    }
  }
}
$('#today').textContent = '오늘: ' + format(today,true);
for (const name of new Set([...timetable.flat(),'음악','미술','정보','기타'])) {
  $('select[name=subject]').add(new Option(name));
}
function renderWeek() {
  $('#week-label').textContent = format(iso(monday)) + ' – ' + format(iso(monday+4));
  const headings = document.querySelectorAll('thead th');
  for (let column = 0; column < 5; column++) {
    headings[column + 1].textContent = format(iso(monday+column), true);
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
      input.value = slots(date)[index] ?? '';
      input.setAttribute('aria-label', format(date,true) + ' ' + period);
      row.insertCell().append(input);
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
$('#editor').oninput = () => { $('#editor').dataset.dirty = 'true'; };
$('#editor').onsubmit = event => {
  event.preventDefault();
  const selections = new FormData(event.currentTarget);
  for (let column = 0; column < 5; column++) {
    studyDays[iso(monday+column)] = selections.getAll('study-' + iso(monday+column));
    calendar[iso(monday+column)] = Array.from($('tbody').rows, row => row.cells[column+1].firstChild.value.trim());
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
form.onsubmit = event => {
  event.preventDefault();
  added.unshift({...Object.fromEntries(new FormData(form)), posted:iso(0)});
  const result = save('notices',added);
  form.reset();
  render();
  history.pushState(null,'','#list');
  show();
  $('[role=status]').textContent = result;
};

const links = [...document.querySelectorAll('nav a')];
function show() {
  const active = links.find(a => a.hash === location.hash) || links[0];
  const page = active.hash.slice(1);
  for (const link of links) {
    if (link === active) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  for (const section of document.querySelectorAll('main > section')) {
    section.hidden = section.id !== (['new','list'].includes(page) ? 'board' : page);
  }
  $('#board').dataset.page = page;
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
