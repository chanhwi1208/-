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
let schedule = read('table', timetable);
const initial = samples.map(n => ({
  ...n, posted:iso(n.posted), date:n.due == null ? '' : iso(n.due)
}));
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
const assignment = n => ['수행평가','보고서'].includes(n.type);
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
  const upcoming = notices.filter(n => n.date >= iso(0)).sort((a,b) => a.date.localeCompare(b.date));
  const tasks = upcoming.filter(assignment);
  $('#notices').replaceChildren(...notices.map(n => card(n)));
  $('#deadlines').replaceChildren(...tasks.map(n => card(n,true)));
  $('#tasks').replaceChildren(...tasks.slice(0,2).map(n => {
    const li = element('li','[' + n.type + '] ' + n.title);
    li.append(element('span',countdown(n.date),'pill'));
    return li;
  }));
  const changes = upcoming.filter(n => n.type === '시간표변경');
  $('#changes').replaceChildren(...changes.map(n => element('li',format(n.date,true) + ' ' + n.body)));
  if (!changes.length) $('#changes').textContent = '예정된 변경이 없습니다.';
  const column = now.getDay()-1;
  $('#lessons').replaceChildren(...schedule.map((row,i) => {
    const line = element('div','');
    line.append(element('b',i+1+'교시'),row[column] || '—');
    return line;
  }));
  if (column < 0 || column > 4) $('#lessons').textContent = '오늘은 수업이 없습니다.';
}
$('#today').textContent = '오늘: ' + format(today,true);
for (const name of new Set([...timetable.flat(),'음악','미술','정보','기타'])) {
  $('select[name=subject]').add(new Option(name));
}
schedule.forEach((row,i) => {
  const tr = $('tbody').insertRow();
  tr.append(element('th',i+1+'교시'));
  row.forEach((value,j) => {
    const input = element('input','');
    input.value = value;
    input.setAttribute('aria-label',days[j+1]+'요일 '+(i+1)+'교시');
    tr.insertCell().append(input);
  });
});
$('#editor').onsubmit = event => {
  event.preventDefault();
  schedule = Array.from($('tbody').rows, row => Array.from(row.querySelectorAll('input'), input => input.value.trim()));
  $('[role=status]').textContent = save('table',schedule);
  render();
};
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
