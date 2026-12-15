const photoInput = $('#photo');
const review = $('#photo-review');
const photoStatus = $('#photo-status');
const manualReview = $('#manual-review');
const manualButton = $('#manual-event');
const saveSelection = $('#save-photo-selection');
function updateSelectionCount() {
  const count = review.querySelectorAll('.candidate-selected:checked').length;
  saveSelection.textContent = '선택한 ' + count + '건 저장';
  saveSelection.disabled = count === 0;
}
review.addEventListener('change',updateSelectionCount);
let ocrLibrary;
let previewUrl;

function loadOCR() {
  if (!ocrLibrary) {
    ocrLibrary = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        script.remove();
        ocrLibrary = undefined;
        reject(new Error('OCR library unavailable'));
      };
      document.head.append(script);
    });
  }
  return ocrLibrary;
}

function extractDates(text) {
  const dates = new Set();
  const pattern = /(?:(\d{4})\s*(?:년|[.\/-])\s*)?(\d{1,2})\s*(?:월|[.\/-])\s*(\d{1,2})(?:\s*일)?(?!\d)/g;
  for (const [, year, month, dayOfMonth] of text.matchAll(pattern)) {
    const guessedYear = Number(year || now.getFullYear());
    const date = new Date(Date.UTC(guessedYear, Number(month)-1, Number(dayOfMonth)));
    if (date.getUTCMonth() === Number(month)-1 && date.getUTCDate() === Number(dayOfMonth)) {
      dates.add(date.toISOString().slice(0,10));
    }
  }
  return [...dates];
}

async function readPhotoData(file, includeLayout = false) {
  const tesseract = await loadOCR();
  const worker = await tesseract.createWorker('kor+eng');
  try {
    if (includeLayout) await worker.setParameters({tessedit_pageseg_mode:tesseract.PSM.SINGLE_COLUMN});
    const {data} = await worker.recognize(file, {}, {text:true,tsv:includeLayout});
    return data;
  } finally {
    await worker.terminate().catch(() => {});
  }
}

async function readPhotoText(file) {
  return (await readPhotoData(file)).text;
}

photoInput.onchange = () => readEventPhoto(photoInput.files[0]);

async function readEventPhoto(file) {
  if (!file || photoInput.disabled) return;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  $('#photo-image').src = previewUrl;
  $('#photo-preview').hidden = false;
  photoInput.disabled = true;
  review.reset();
  $('#photo-options').replaceChildren();
  review.hidden = true;
  updateSelectionCount();
  photoStatus.textContent = '사진에서 날짜와 제목을 읽는 중입니다.';
  try {
    const text = await readPhotoText(file);
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
    const heading = lines.find(line => /수행\s*평가|시험|고사/.test(line)) || '';
    const candidates = lines.flatMap((line,index) => {
      const nearby = lines[index-1] || heading;
      const context = extractDates(nearby).length ? line : [nearby,line].filter(Boolean).join(' / ');
      const kind = /공지일|게시일|작성일|배부일/.test(line) ? '공지일 후보' :
        /제출|마감/.test(line) ? '제출일 후보' :
        /시험|고사/.test(line) ? '시험일 후보' : '날짜 확인 필요';
      const type = /보고서/.test(context) ? '보고서' : /시험|고사/.test(context) ? '시험' : '수행평가';
      return extractDates(line).map(date => ({
        date, title: line.replace(/^[\s•·-]+/,'').slice(0,140), type, context, kind
      }));
    });
    $('#photo-options').replaceChildren();
    candidates.forEach(candidate => {
      const row = element('fieldset','');
      const select = document.createElement('input');
      select.type = 'checkbox';
      select.className = 'candidate-selected';
      const title = document.createElement('input');
      title.value = candidate.title;
      title.setAttribute('aria-label','일정 제목');
      const date = document.createElement('input');
      date.type = 'date';
      date.value = candidate.date;
      date.setAttribute('aria-label','일정 날짜');
      const type = document.createElement('select');
      for (const value of ['수행평가','시험','보고서']) type.add(new Option(value));
      type.value = candidate.type;
      type.setAttribute('aria-label','일정 유형');
      const duplicate = photoEvents.some(item => taskKey(item) === taskKey(candidate));
      const label = element('label','');
      label.append(select,duplicate ? '이미 등록됨' : '이 일정 추가');
      row.append(element('legend',candidate.kind),element('p',candidate.context,'ocr-context'),label,title,date,type);
      $('#photo-options').append(row);
    });
    review.hidden = !candidates.length;
    photoStatus.textContent = candidates.length
      ? '날짜와 주변 문구를 확인하고 저장할 일정을 체크하세요. 연도가 없으면 올해로 표시합니다.'
      : '날짜를 읽지 못했어요. ‘일정 직접 입력’을 눌러 추가할 수 있어요.';
  } catch {
    photoStatus.textContent = '사진을 읽지 못했어요. 일정 정보를 직접 입력할 수 있습니다.';
  } finally {
    updateSelectionCount();
    photoInput.disabled = false;
    photoInput.value = '';
  }
}

manualButton.onclick = () => {
  manualReview.hidden = !manualReview.hidden;
  manualButton.setAttribute('aria-expanded',String(!manualReview.hidden));
  if (!manualReview.hidden) manualReview.elements.title.focus();
};

function saveEvents(entries) {
  if (!entries.length || entries.some(entry => !entry.title || !entry.date)) {
    photoStatus.textContent = '저장할 일정의 제목과 날짜를 확인해 주세요.';
    return false;
  }
  const keys = new Set(photoEvents.map(taskKey));
  const nextEvents = [...photoEvents];
  for (const entry of entries) {
    const key = taskKey(entry);
    if (keys.has(key)) continue;
    keys.add(key);
    nextEvents.push(entry);
  }
  const addedCount = nextEvents.length - photoEvents.length;
  if (!addedCount) {
    photoStatus.textContent = '같은 일정이 이미 등록되어 있어요.';
    return true;
  }
  const result = save('photoEvents',nextEvents);
  photoEvents.splice(0,photoEvents.length,...nextEvents);
  photoStatus.textContent = addedCount + '건 · ' + result;
  render();
  return true;
}
review.onsubmit = event => {
  event.preventDefault();
  const entries = Array.from(review.querySelectorAll('.candidate-selected:checked'), checkbox => {
    const [, title, date, type] = checkbox.closest('fieldset').querySelectorAll('input,select');
    return {title:title.value.trim(),date:date.value,type:type.value};
  });
  if (saveEvents(entries)) {
    $('#photo-options').replaceChildren();
    updateSelectionCount();
    review.hidden = true;
  }
};
manualReview.onsubmit = event => {
  event.preventDefault();
  const entry = Object.fromEntries(new FormData(manualReview));
  entry.title = entry.title.trim();
  if (saveEvents([entry])) {
    manualReview.reset();
    manualReview.hidden = true;
    manualButton.setAttribute('aria-expanded','false');
  }
};
