# 작업 규칙

## 버전 관리: jj 우선

- 이 디렉터리에서는 버전 관리에 Jujutsu(`jj`)를 우선 사용한다.
- 작업 전후 상태와 변경 사항은 `jj status`, `jj diff`, `jj log`로 확인한다.
- 변경 기록은 `jj describe`와 `jj new`, 브랜치 관리는 `jj bookmark`를 사용한다.
- 원격 동기화는 `jj git fetch`, `jj git push`를 사용한다.
- 일반적인 작업에 `git add`, `git commit`, `git checkout`, `git rebase`, `git push`를 사용하지 않는다.

## 듀얼 모드 프로젝트 구조 (`web/` vs `lab/`)

- **`web/`**: Vercel 배포 및 브라우저 기반 3D 시각화 애플리케이션(React 19 + Three.js / R3F + Tailwind CSS v4). 시뮬레이션 및 스냅샷 JSON 재생 모드로 동작한다.
- **`lab/`**: 로컬 머신에서 터미널만으로 실행하는 실전 Kubernetes(`k3d`) + GitOps(`Argo CD`, `Kustomize`, `k9s`) 실습 환경.
- `lab/scripts/export-snapshot.mjs`로 실제 클러스터 상태를 JSON으로 내보내 `web/`에서 불러와 리플레이할 수 있다.
