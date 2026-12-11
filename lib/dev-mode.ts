/**
 * 개발자 모드: 건의·제보 게시판에서 운영자 비밀번호로 로그인하면 켜지고, 로그아웃하면 꺼진다.
 * 이 표시는 브라우저 안에서만 쓰는 개발용 도구(스크린샷 입력 등)를 보이게 할 뿐이며,
 * 서버 권한은 주지 않는다. 운영자 비밀번호 자체는 여기에 저장하지 않는다.
 */
const DEV_MODE_KEY = 'maple-dev-mode';

export function readDevMode() {
  try {
    return localStorage.getItem(DEV_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeDevMode(on: boolean) {
  try {
    if (on) localStorage.setItem(DEV_MODE_KEY, '1');
    else localStorage.removeItem(DEV_MODE_KEY);
  } catch {}
}
