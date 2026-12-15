const storageFields = ['notices','studyDays','table','calendar','photoEvents','completed','profile'];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const strings = value => Array.isArray(value) && value.every(item => typeof item === 'string');
const rows = value => Array.isArray(value) && value.every(strings);
const events = value => Array.isArray(value) && value.every(item =>
  isObject(item) && typeof item.title === 'string' && typeof item.type === 'string' &&
  typeof item.date === 'string' && (!item.date || datePattern.test(item.date)) &&
  ['subject','posted','body'].every(key => item[key] === undefined || typeof item[key] === 'string'));
const dated = value => isObject(value) &&
  Object.entries(value).every(([key, items]) => datePattern.test(key) && strings(items));
const validators = {
  notices: events, photoEvents: events, studyDays: dated,
  calendar: value => isObject(value) && Object.entries(value).every(([date,entries]) =>
    datePattern.test(date) && Array.isArray(entries) && entries.every(item => item === null || typeof item === 'string')),
  table: rows, completed: strings,
  profile: value => isObject(value) && ['grade','room','number','name'].every(key => typeof value[key] === 'string')
};

$('#export-data').onclick = () => {
  const data = {};
  for (const key of storageFields) {
    const value = read(key,null);
    if (value !== null) data[key] = value;
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify({version:1,data},null,2)], {type:'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'classflow-' + iso(0) + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
};

$('#import-data').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  const status = $('#backup-status');
  const previous = new Map();
  try {
    if (file.size > 2_000_000) throw new Error('파일이 너무 큽니다.');
    const backup = JSON.parse(await file.text());
    if (backup.version !== 1 || !isObject(backup.data)) throw new Error('ClassFlow 백업 파일을 선택해 주세요.');
    const entries = Object.entries(backup.data);
    if (entries.some(([key,value]) => !storageFields.includes(key) || !validators[key](value))) {
      throw new Error('지원하지 않는 백업 데이터입니다.');
    }
    if (!entries.length || !confirm('백업에 포함된 항목을 이 브라우저의 데이터에 덮어쓸까요?')) return;
    for (const [key,value] of entries) {
      const storageKey = 'classflow.' + key;
      previous.set(storageKey,localStorage.getItem(storageKey));
      localStorage.setItem(storageKey,JSON.stringify(value));
    }
    location.reload();
  } catch (error) {
    for (const [key,value] of previous) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key,value);
    }
    status.textContent = '가져오지 못했습니다. ' + error.message;
  } finally {
    event.target.value = '';
  }
};
