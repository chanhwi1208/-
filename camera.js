const cameraDialog = $('#camera-dialog');
const cameraVideo = $('#camera-video');
const captureButton = $('#camera-capture');
let cameraStream;
let cameraRequest;
let schedulePreviewUrl;

function releaseCamera() {
  cameraRequest = null;
  cameraStream?.getTracks().forEach(track => track.stop());
  cameraStream = null;
  cameraVideo.srcObject = null;
}
cameraDialog.addEventListener('close',() => {
  if (!cameraDialog.open) releaseCamera();
});
$('#camera-close').onclick = () => cameraDialog.close();

async function openCamera(title, onCapture) {
  if (cameraDialog.open) return;
  const session = {onCapture};
  cameraRequest = session;
  $('#camera-title').textContent = title;
  $('#camera-status').textContent = '카메라 권한을 허용해 주세요.';
  captureButton.disabled = true;
  cameraVideo.hidden = true;
  cameraDialog.showModal();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable');
    const stream = await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:'environment'}},audio:false
    });
    if (cameraRequest !== session || !cameraDialog.open) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    cameraStream = stream;
    cameraVideo.srcObject = stream;
    await cameraVideo.play();
    if (cameraRequest !== session || !cameraDialog.open) return;
    cameraVideo.hidden = false;
    captureButton.disabled = false;
    $('#camera-status').textContent = '종이 전체가 보이게 맞추고 사진을 찍으세요.';
  } catch {
    if (cameraRequest !== session) return;
    releaseCamera();
    $('#camera-status').textContent = '카메라를 열 수 없어요. 권한을 확인하거나 닫고 사진을 선택해 주세요.';
  }
}
captureButton.onclick = () => {
  const session = cameraRequest;
  if (!session || !cameraVideo.videoWidth) return;
  captureButton.disabled = true;
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,2200 / Math.max(cameraVideo.videoWidth,cameraVideo.videoHeight));
  canvas.width = Math.round(cameraVideo.videoWidth*scale);
  canvas.height = Math.round(cameraVideo.videoHeight*scale);
  canvas.getContext('2d').drawImage(cameraVideo,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob => {
    if (cameraRequest !== session || !cameraDialog.open) return;
    if (!blob) {
      $('#camera-status').textContent = '사진을 만들지 못했어요. 다시 찍어 주세요.';
      captureButton.disabled = false;
      return;
    }
    cameraDialog.close();
    releaseCamera();
    session.onCapture(blob);
  },'image/jpeg',0.92);
};
$('#event-camera').onclick = () => {
  if (!photoInput.disabled) openCamera('일정 안내문 촬영',readEventPhoto);
};

const schedulePhoto = $('#schedule-photo');
const scheduleStatus = $('#schedule-photo-status');

function recognizeTimetableRows(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*[|│]?\s*([1-7])(?:\s*교시)?[.)：:]?(?:\s*[|│]\s*|\s+)(.+)$/);
    if (!match) continue;
    const content = match[2].replace(/[|│]\s*$/,'').trim();
    const subjects = /[|│]/.test(content)
      ? content.split(/[|│]/).map(subject => subject.trim())
      : content.split(/\s+/);
    if (subjects.length !== 5 || !subjects.every(subject => /[가-힣A-Za-z]/.test(subject))) continue;
    rows.set(Number(match[1])-1,subjects);
  }
  return rows;
}
function timetableWords(tsv) {
  return (tsv ?? '').split('\n').slice(1).flatMap(line => {
    const fields = line.split('\t');
    const value = fields[11]?.trim();
    if (fields[0] !== '5' || !value) return [];
    const [left,top,width,height,confidence] = fields.slice(6,11).map(Number);
    if (![left,top,width,height,confidence].every(Number.isFinite) || width <= 0 || height <= 0) return [];
    return [{value, x:left+width/2, y:top+height/2, width, height,confidence}];
  });
}

function closestIndex(items, target) {
  return items.reduce((best,value,index) =>
    Math.abs(value-target) < Math.abs(items[best]-target) ? index : best,0);
}

function recognizeTimetableLayout(tsv) {
  const words = timetableWords(tsv);
  const weekdayNames = [...'월화수목금'];
  const headers = words.filter(word => word.confidence >= 45 && /^(월|화|수|목|금)(요일)?$/.test(word.value));
  let columns;
  for (const monday of headers.filter(word => word.value[0] === '월')) {
    const line = headers.filter(word => Math.abs(word.y-monday.y) <= Math.max(word.height,monday.height));
    const sequence = weekdayNames.map(day => line.filter(word => word.value[0] === day));
    if (sequence.some(matches => matches.length !== 1)) continue;
    const anchors = sequence.map(matches => matches[0]);
    const x = anchors.map(word => word.x);
    if (x.some((value,index) => index && value <= x[index-1])) continue;
    columns = {x, top:Math.max(...anchors.map(word => word.y + word.height/2))};
    break;
  }
  if (!columns) return new Map();

  const firstGap = columns.x[1]-columns.x[0];
  const lastGap = columns.x[4]-columns.x[3];
  const leftEdge = columns.x[0]-firstGap*0.58;
  const rightEdge = columns.x[4]+lastGap*0.58;
  const rowMarkers = words.filter(word =>
    word.confidence >= 45 && word.y > columns.top &&
    word.x < leftEdge && word.x > leftEdge-firstGap*1.5 && /^[1-7](교시)?[.)]?$/.test(word.value)
  ).map(word => ({...word,period:Number(word.value[0])-1})).sort((a,b) => a.y-b.y);
  if (rowMarkers.length < 2 || rowMarkers.some((row,index) => index && row.period <= rowMarkers[index-1].period)) return new Map();

  const rowY = rowMarkers.map(row => row.y);
  const rowSpacing = rowMarkers.slice(1).map((row,index) =>
    (row.y-rowMarkers[index].y)/(row.period-rowMarkers[index].period));
  rowSpacing.sort((a,b) => a-b);
  const halfRow = rowSpacing[Math.floor(rowSpacing.length/2)] * 0.47;
  const buckets = rowMarkers.map(() => Array.from({length:5},() => []));
  for (const word of words) {
    if (word.x < leftEdge || word.x > rightEdge || word.y <= columns.top || !/[가-힣A-Za-z]/.test(word.value)) continue;
    const row = closestIndex(rowY,word.y);
    if (Math.abs(rowY[row]-word.y) > halfRow) continue;
    const column = closestIndex(columns.x,word.x);
    const left = column === 0 ? leftEdge : (columns.x[column-1]+columns.x[column])/2;
    const right = column === 4 ? rightEdge : (columns.x[column]+columns.x[column+1])/2;
    if (word.x-word.width/2 < left || word.x+word.width/2 > right) continue;
    buckets[row][column].push(word);
  }
  const rows = new Map();
  for (const [index,row] of rowMarkers.entries()) {
    const cells = buckets[index].map(cell => {
      if (!cell.length || cell.some(word => word.confidence < 55)) return null;
      return cell.sort((a,b) => Math.abs(a.y-b.y) < Math.min(a.height,b.height)/3 ? a.x-b.x : a.y-b.y).map(word => word.value).join(' ');
    });
    if (cells.some(Boolean)) rows.set(row.period,cells);
  }
  return rows;
}

async function readSchedulePhoto(file) {
  if (!file || schedulePhoto.disabled) return;
  if ($('#editor').dataset.dirty && !confirm('저장하지 않은 시간표 변경을 버리고 사진을 읽을까요?')) {
    schedulePhoto.value = '';
    return;
  }
  schedulePhoto.disabled = true;
  $('#schedule-camera').disabled = true;
  if (schedulePreviewUrl) URL.revokeObjectURL(schedulePreviewUrl);
  schedulePreviewUrl = URL.createObjectURL(file);
  $('#schedule-image').src = schedulePreviewUrl;
  $('#schedule-preview').hidden = false;
  scheduleStatus.textContent = '사진에서 교시와 과목을 읽는 중이에요.';
  try {
    const data = await readPhotoData(file,true);
    const layoutRows = recognizeTimetableLayout(data.tsv);
    const rows = layoutRows.size ? layoutRows : recognizeTimetableRows(data.text);
    if (!rows.size) {
      scheduleStatus.textContent = '요일이나 교시를 찾지 못했어요. 월~금 제목과 1~7교시 번호가 함께 보이도록 표 부분을 잘라 다시 올려 보세요.';
      return;
    }
    if ($('#editor').dataset.dirty && !confirm('사진으로 읽은 시간표 초안을 열고 기존 편집 내용을 바꿀까요?')) return;
    editingBasic = true;
    renderWeek();
    let recognized = 0;
    for (const [period,subjects] of rows) {
      $('tbody').rows[period].querySelectorAll('input').forEach((input, column) => {
        if (subjects[column] == null) return;
        input.value = subjects[column];
        input.classList.add('photo-filled');
        recognized++;
      });
    }
    $('#editor').dataset.dirty = 'true';
    scheduleStatus.textContent = '읽은 ' + recognized + '칸을 파란 테두리로 표시했어요. 나머지 칸은 그대로 두었어요. 원본과 비교한 뒤 ‘매주 반복 시간표 저장’을 눌러 주세요.';
    $('[role=status]').textContent = scheduleStatus.textContent;
    $('#week-label').scrollIntoView({block:'center'});
  } catch {
    scheduleStatus.textContent = '시간표 사진을 읽지 못했어요. 다시 시도하거나 직접 입력해 주세요.';
  } finally {
    schedulePhoto.disabled = false;
    $('#schedule-camera').disabled = false;
    schedulePhoto.value = '';
  }
}
schedulePhoto.onchange = () => readSchedulePhoto(schedulePhoto.files[0]);
$('#schedule-camera').onclick = () => openCamera('종이 시간표 촬영',readSchedulePhoto);
