import { LAB_IMAGE, LAB_IMAGE_STATUS, LAB_NEXT_IMAGE, labImageRollout } from '../data/localLab'
import { TerminalCommand } from './TerminalCommand'

export function ContainerImageGuide() {
  return (
    <details id="image-lab" className="border-b border-[var(--border-hairline)] px-5 py-3 text-sm text-[var(--ink-secondary)]">
      <summary className="min-h-9 cursor-pointer py-1.5 font-semibold text-[var(--ink-primary)]">이미지와 태그 · 로컬 실습</summary>
      <p className="mt-2 max-w-[65ch] leading-relaxed">
        <code className="text-[var(--ink-primary)]">{LAB_IMAGE}</code>에서 <code>traefik/whoami</code>는 이미지 이름, <code>v1.10</code>은 태그입니다.
        이 이미지 이름에는 레지스트리 주소가 생략되어 있어 Docker Hub에서 가져옵니다. 태그를 바꾸면 Pod 템플릿이 달라져 Deployment가 새 Pod를 만듭니다.
      </p>

      <h4 className="mt-4 font-semibold text-[var(--ink-primary)]">Docker에서 같은 웹앱 실행</h4>
      <p className="mt-1 leading-relaxed">Docker Desktop을 켠 뒤 첫 명령을 실행하고, 다른 터미널에서 요청을 보내세요. 응답을 확인한 뒤 첫 터미널에서 Ctrl+C를 누르면 컨테이너가 정리됩니다.</p>
      <TerminalCommand label="컨테이너 실행" command={`docker run --rm -p 127.0.0.1:18080:80 ${LAB_IMAGE}`} />
      <TerminalCommand label="Docker 웹앱에 요청" command="curl -fsS http://127.0.0.1:18080/" />
      <details className="mt-2">
        <summary className="cursor-pointer py-1 text-xs text-[var(--ink-blue-soft)]">Windows에서 Ubuntu의 localhost 접속이 안 될 때</summary>
        <TerminalCommand label="PowerShell · Docker 웹앱에 요청" command="curl.exe -fsS http://127.0.0.1:18080/" />
      </details>

      <h4 className="mt-4 font-semibold text-[var(--ink-primary)]">Kubernetes에서 이미지 버전 변경</h4>
      <p className="mt-1 leading-relaxed">기본 웹앱을 배포하고 Argo CD Application을 연결하기 전에 실행하세요. 태그를 <code>v1.11.0</code>으로 바꾸면 새 Pod 이름과 이미지가 나타납니다. 아직 종료 중인 Pod는 <code>DELETING</code>에 시각이 표시됩니다. 관찰을 마치면 기존 태그를 복원하세요.</p>
      <TerminalCommand label="현재 Pod 이미지 확인" command={LAB_IMAGE_STATUS} />
      <TerminalCommand label="새 이미지 롤아웃" command={labImageRollout(LAB_NEXT_IMAGE)} />
      <TerminalCommand label="기존 이미지 복원" command={labImageRollout(LAB_IMAGE)} />
    </details>
  )
}
