const joinForm = $('#join-class');
const classroomStatus = $('#class-status');
let inviteCode = '';
const sharedConfigured = /^https:\/\//.test(sharedConfig.url) && Boolean(sharedConfig.publishableKey);

async function classRequest(operation, code, parameters = {}) {
  const endpoint = new URL('/rest/v1/rpc/' + operation, sharedConfig.url);
  const response = await fetch(endpoint, {
    method:'POST',
    headers:{'Content-Type':'application/json',apikey:sharedConfig.publishableKey},
    body:JSON.stringify({invite_code:code,...parameters})
  });
  if (!response.ok) throw new Error('Classroom request failed');
  return response.json();
}
function setClassroom(data) {
  sharedNotices = data.notices;
  classroomStatus.textContent = data.name + ' · 공용 게시판';
  $('#leave-class').hidden = false;
  render();
}
joinForm.onsubmit = async event => {
  event.preventDefault();
  if (!sharedConfigured) return;
  const code = joinForm.elements.code.value.trim();
  const button = joinForm.querySelector('button');
  button.disabled = true;
  try {
    const data = await classRequest('classflow_read_board',code);
    inviteCode = code;
    joinForm.reset();
    setClassroom(data);
  } catch {
    classroomStatus.textContent = '게시판을 열 수 없어요. 초대 코드와 인터넷 연결을 확인해 주세요.';
  } finally {
    button.disabled = false;
  }
};
$('#leave-class').onclick = () => {
  inviteCode = '';
  sharedNotices = null;
  $('#leave-class').hidden = true;
  classroomStatus.textContent = '이 브라우저의 공지를 보고 있어요.';
  render();
};
async function publishSharedNotice(notice) {
  const code = inviteCode;
  const data = await classRequest('classflow_post_notice',code,{notice});
  if (inviteCode === code) setClassroom(data);
}
window.addEventListener('hashchange', async () => {
  if (!inviteCode || !['#home','#list'].includes(location.hash)) return;
  const code = inviteCode;
  try {
    const data = await classRequest('classflow_read_board',code);
    if (inviteCode === code) setClassroom(data);
  } catch {
    if (inviteCode === code) classroomStatus.textContent = '새 공지를 불러오지 못했습니다.';
  }
});
if (!sharedConfigured) {
  joinForm.hidden = true;
  classroomStatus.textContent = '학급 게시판 연결 준비 중 · 이 브라우저에 저장된 공지만 표시합니다.';
}
