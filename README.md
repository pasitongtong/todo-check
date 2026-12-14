# 할일 체크

회원 전용 할일 체크 웹앱(PWA). 안드로이드·아이폰(홈 화면에 추가)·PC 브라우저에서 같은 주소로 사용합니다.

- 아이디/비밀번호 회원가입, 회원별 할일 클라우드 저장 (Supabase)
- 할일 체크, 남은 할일 숫자 (화면 + 앱 아이콘 배지)
- 마감 알람: 앱이 열려 있으면 소리·진동·대화상자, 닫혀 있으면 푸시 알림 (5분마다 서버 확인)
- 마감 전 미리 알림, 매일 남은 할일 알림
- 달력: 날짜별 완료한 일·마감 일정·추가한 일

## 구조
- `src/` React + TypeScript + Vite + MUI 앱
- `supabase/schema.sql` DB 표·보안 정책 (Supabase SQL Editor 에서 실행)
- `server/` 푸시 알림 발송 (`remind.mjs`, GitHub Actions `remind.yml` 이 5분마다 실행)
- `.github/workflows/deploy.yml` GitHub Pages 배포

## 설정값 (GitHub 저장소 Settings → Secrets and variables → Actions)
- Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY`(publishable key), `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`, `APP_URL`
- Secrets: `SUPABASE_SERVICE_ROLE_KEY`(secret key), `VAPID_PRIVATE_KEY`

## 원작
[maciekt07/TodoApp](https://github.com/maciekt07/TodoApp) (MIT License) 를 바탕으로 수정했습니다. `LICENSE` 참고.
