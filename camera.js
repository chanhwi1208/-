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
    const rows = recognizeTimetableRows(await readPhotoText(file));
    if (!rows.size) {
      scheduleStatus.textContent = '월~금 과목 다섯 개가 있는 교시를 찾지 못했어요. 사진을 다시 찍거나 기본 시간표에서 직접 입력해 주세요.';
      return;
    }
    if ($('#editor').dataset.dirty && !confirm('사진으로 읽은 시간표 초안을 열고 기존 편집 내용을 바꿀까요?')) return;
    editingBasic = true;
    renderWeek();
    for (const [period,subjects] of rows) {
      $('tbody').rows[period].querySelectorAll('input').forEach((input, column) => {
        input.value = subjects[column];
      });
    }
    $('#editor').dataset.dirty = 'true';
    scheduleStatus.textContent = rows.size + '개 교시를 기본 시간표 초안에 채웠어요. 원본과 비교한 다음 ‘시간표 저장’을 눌러 주세요.';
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
