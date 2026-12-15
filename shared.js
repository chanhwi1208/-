const joinForm = $('#join-class');
const createClassForm = $('#create-class');
const classroomStatus = $('#class-status');
const accessDialog = $('#access-dialog');
const accessStatus = $('#access-status');
let access = null;
let previousAccess = null;
const sharedConfigured = /^https:\/\//.test(sharedConfig.url) && Boolean(sharedConfig.publishableKey);

async function classRequest(operation, parameters) {
  const endpoint = new URL('/rest/v1/rpc/' + operation, sharedConfig.url);
  const response = await fetch(endpoint, {
    method:'POST',
    headers:{'Content-Type':'application/json',apikey:sharedConfig.publishableKey},
    body:JSON.stringify(parameters)
  });
  if (!response.ok) throw new Error('Classroom request failed');
  return response.json();
}
function setClassroom(data, choice) {
  access = choice;
  sharedNotices = data?.notices ?? null;
  try { sessionStorage.setItem('classflow.access',JSON.stringify(choice)); } catch {}
  const label = data ? data.name + ' · 학급 공지' : '시연용 공지 · 이 브라우저에 저장';
  classroomStatus.textContent = label;
  $('#class-label').textContent = label;
  $('#open-access').textContent = data ? '이용 방식 변경' : '학급 게시판 참여';
  $('#leave-class').hidden = !data;
  $('#teacher-invite').hidden = choice.role !== 'teacher';
  $('#teacher-code').value = choice.role === 'teacher' ? choice.code : '';
  accessDialog.close();
  render();
}
function chooseRole(role) {
  $('#access-options').hidden = Boolean(role);
  $('#access-back').hidden = !role;
  joinForm.hidden = role !== 'student';
  createClassForm.hidden = role !== 'teacher';
  const copy = {
    student: ['학급 참여하기','선생님에게 받은 참여 코드를 입력하세요.'],
    teacher: ['반 개설하기','반 이름을 정하면 학생에게 보낼 코드가 만들어져요.']
  };
  const [title, intro] = copy[role] ?? ['ClassFlow 시작하기','원하는 이용 방식을 선택하세요.'];
  $('#access-title').textContent = title;
  $('#access-intro').textContent = intro;
  accessStatus.textContent = '';
  if (!role && accessDialog.open) $('#access-title').focus();
  if (role === 'student') joinForm.elements.code.focus();
  if (role === 'teacher') createClassForm.elements.name.focus();
}
function openAccess() {
  previousAccess = access;
  chooseRole(null);
  if (!accessDialog.open) accessDialog.showModal();
}
function dismissAccess() {
  if (activeRequest) return;
  if (previousAccess) accessDialog.close();
  else setClassroom(null,{role:'general'});
}
$('#close-access').onclick = dismissAccess;
accessDialog.oncancel = event => {
  event.preventDefault();
  dismissAccess();
};
let activeRequest = false;
async function submitAccess(form, action, errorMessage) {
  if (activeRequest) return;
  activeRequest = true;
  const buttons = Array.from(accessDialog.querySelectorAll('button'));
  buttons.forEach(button => { button.disabled = true; });
  accessStatus.textContent = '학급 게시판에 연결 중이에요.';
  try {
    if (!sharedConfigured) throw new Error('Missing project configuration');
    await action();
    form.reset();
  } catch {
    accessStatus.textContent = errorMessage;
  } finally {
    activeRequest = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}
$('#choose-teacher').onclick = () => chooseRole('teacher');
$('#choose-student').onclick = () => chooseRole('student');
$('#choose-general').onclick = () => setClassroom(null,{role:'general'});
$('#access-back').onclick = () => chooseRole(null);
$('#open-access').onclick = openAccess;
$('#leave-class').onclick = openAccess;
$('#copy-invite').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#teacher-code').value);
    $('[role=status]').textContent = '참여 코드를 복사했어요.';
  } catch {
    $('#teacher-code').select();
    $('[role=status]').textContent = '선택한 참여 코드를 복사해 주세요.';
  }
};
joinForm.onsubmit = event => {
  event.preventDefault();
  const code = joinForm.elements.code.value.trim();
  submitAccess(joinForm, async () => {
    const data = await classRequest('classflow_read_board',{invite_code:code});
    setClassroom(data,{role:'student',code});
  }, '참여하지 못했어요. 선생님에게 받은 코드와 인터넷 연결을 확인해 주세요.');
};
createClassForm.onsubmit = event => {
  event.preventDefault();
  const className = createClassForm.elements.name.value.trim();
  submitAccess(createClassForm, async () => {
    const data = await classRequest('classflow_create_classroom',{class_name:className});
    setClassroom(data,{role:'teacher',code:data.code});
    history.replaceState(null,'','#home');
    show();
  }, '반을 만들지 못했어요. 반 이름과 인터넷 연결을 확인해 주세요.');
};
async function publishSharedNotice(notice) {
  const choice = access;
  const data = await classRequest('classflow_post_notice',{invite_code:choice.code,notice});
  if (access === choice) setClassroom(data,choice);
}
window.addEventListener('hashchange', async () => {
  const choice = access;
  if (!choice?.code || !['#home','#list'].includes(location.hash)) return;
  try {
    const data = await classRequest('classflow_read_board',{invite_code:choice.code});
    if (access === choice) {
      sharedNotices = data.notices;
      render();
    }
  } catch {
    if (access === choice) classroomStatus.textContent = '새 공지를 불러오지 못했습니다.';
  }
});
async function restoreAccess() {
  try {
    const choice = JSON.parse(sessionStorage.getItem('classflow.access'));
    if (choice?.role === 'general') return setClassroom(null,choice);
    if (sharedConfigured && choice?.code && ['teacher','student'].includes(choice.role)) {
      const data = await classRequest('classflow_read_board',{invite_code:choice.code});
      return setClassroom(data,choice);
    }
  } catch {}
  openAccess();
}
restoreAccess();
