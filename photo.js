const photoInput = $('#photo');
const review = $('#photo-review');
const photoStatus = $('#photo-status');
let ocrLibrary;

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

function extractDate(text) {
  const dates = new Set();
  const pattern = /(?:(\d{4})\s*(?:년|[.\/-])\s*)?(\d{1,2})\s*(?:월|[.\/-])\s*(\d{1,2})(?:\s*일)?(?!\d)/g;
  for (const [, year, month, dayOfMonth] of text.matchAll(pattern)) {
    const guessedYear = Number(year || now.getFullYear());
    const date = new Date(Date.UTC(guessedYear, Number(month)-1, Number(dayOfMonth)));
    if (date.getUTCMonth() === Number(month)-1 && date.getUTCDate() === Number(dayOfMonth)) {
      dates.add(date.toISOString().slice(0,10));
    }
  }
  return dates.size === 1 ? [...dates][0] : '';
}

photoInput.onchange = async () => {
  const file = photoInput.files[0];
  if (!file) return;
  photoInput.disabled = true;
  review.reset();
  review.hidden = true;
  photoStatus.textContent = '사진에서 날짜와 제목을 읽는 중입니다.';
  let worker;
  try {
    const tesseract = await loadOCR();
    worker = await tesseract.createWorker('kor+eng');
    const { data } = await worker.recognize(file);
    const lines = data.text.split('\n').map(line => line.trim()).filter(Boolean);
    const title = lines.find(line => /수행\s*평가|시험|고사/.test(line)) || '';
    review.elements.title.value = title;
    review.elements.type.value = /시험|고사/.test(title) ? '시험' : '수행평가';
    review.elements.date.value = extractDate(data.text);
    photoStatus.textContent = review.elements.date.value
      ? '읽어 온 날짜와 제목을 확인해 주세요. 연도가 없으면 올해로 입력됩니다.'
      : '날짜를 하나로 특정할 수 없어요. 사진을 보고 날짜를 입력해 주세요.';
  } catch {
    photoStatus.textContent = '사진을 읽지 못했어요. 일정 정보를 직접 입력할 수 있습니다.';
  } finally {
    if (worker) await worker.terminate().catch(() => {});
    review.hidden = false;
    photoInput.disabled = false;
    photoInput.value = '';
  }
};

review.onsubmit = event => {
  event.preventDefault();
  const entry = Object.fromEntries(new FormData(review));
  entry.title = entry.title.trim();
  if (!entry.title) {
    photoStatus.textContent = '일정 제목을 입력해 주세요.';
    return;
  }
  if (!photoEvents.some(item => item.title === entry.title && item.type === entry.type && item.date === entry.date)) {
    photoEvents.push(entry);
  }
  photoStatus.textContent = save('photoEvents', photoEvents);
  review.hidden = true;
  render();
};
