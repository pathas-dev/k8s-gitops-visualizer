import { useState } from 'react'
import {
  LAB_BOOTSTRAP,
  LAB_DELETE_POD,
  LAB_DEPLOY,
  LAB_DOCKER_CHECK,
  LAB_KUBECTL,
  LAB_PREFLIGHT,
  LAB_PROD,
  LAB_REQUEST,
  LAB_ROLLOUT,
  LAB_SCALE_DRIFT,
  LAB_SYNC_STATUS,
  LAB_WINDOWS_PREVIEW_REQUEST,
  LAB_WINDOWS_REQUEST,
} from '../data/localLab'
import { LAB_CREATE_FILES, LAB_FILES, LAB_GUIDE_URL } from '../data/localLabFiles'
import { TerminalCommand } from './TerminalCommand'

const PREPARATION = [
  { name: 'Docker Desktop', purpose: '실습용 컨테이너를 실행하는 엔진' },
  { name: 'k3d', purpose: 'Docker 안에 Kubernetes 클러스터 만들기' },
  { name: 'kubectl', purpose: '클러스터 상태 조회와 앱 배포' },
  { name: 'curl', purpose: '웹앱에 HTTP 요청 보내기' },
]

const LOCAL_LESSONS = [
  {
    text: '준비물에서 기본 웹앱까지 배포한 뒤 실행하세요. 응답의 Hostname이 요청을 처리한 Pod 이름입니다.',
    label: '웹앱에 요청 보내기',
    command: LAB_REQUEST,
  },
  {
    text: '기본 웹앱의 Pod 하나를 삭제합니다. 새 Pod가 목록에 생기고 두 개가 다시 Ready가 되는지 확인하세요.',
    label: 'Pod 삭제 후 복구 관찰',
    command: `${LAB_DELETE_POD} &&\n${LAB_PROD} get pods -l app=demo-web -w`,
  },
  {
    text: '실습 폴더에서 lab/gitops/overlays/prod/patch-replicas.yaml의 replicas를 2에서 3으로 바꾼 뒤 실행하세요. 실험 후 값을 2로 돌리고 같은 명령을 실행합니다.',
    label: '복제본 설정 적용',
    command: `${LAB_KUBECTL} apply -k lab/gitops/overlays/prod &&\n${LAB_ROLLOUT} &&\n${LAB_PROD} get deployment demo-web`,
  },
  {
    text: '내 Git 원격 저장소를 Argo CD Application에 연결한 뒤 확인합니다. Git과 일치하는지(Sync), 앱이 준비됐는지(Health)는 따로 표시됩니다.',
    label: 'Argo CD 동기화와 상태 확인',
    command: LAB_SYNC_STATUS,
  },
]

const LINK = 'font-medium text-[var(--ink-blue-soft)] underline underline-offset-4'

function WindowsLabSetup() {
  return (
    <div className="space-y-3">
      <p className="leading-relaxed">관리자 PowerShell에서 WSL 2와 Ubuntu를 설치하세요. 재시작 안내가 나오면 재부팅하고, Ubuntu를 처음 열어 Linux 사용자 이름과 비밀번호를 설정합니다.</p>
      <TerminalCommand label="PowerShell · Ubuntu 설치" command="wsl --install -d Ubuntu" />
      <TerminalCommand label="PowerShell · WSL 버전 확인" command="wsl -l -v" />
      <p className="leading-relaxed">Ubuntu의 VERSION이 1이면 PowerShell에서 <code>wsl --set-version Ubuntu 2</code>로 바꿉니다. 목록에 표시된 배포판 이름이 다르면 그 이름을 사용하세요. <a href="https://learn.microsoft.com/ko-kr/windows/wsl/install" target="_blank" rel="noreferrer" className={LINK}>Microsoft WSL 설치 안내</a></p>
      <p className="leading-relaxed"><a href="https://docs.docker.com/desktop/setup/install/windows-install/" target="_blank" rel="noreferrer" className={LINK}>Docker Desktop for Windows</a>를 설치하고 실행하세요. Settings → General에서 WSL 2 엔진을 사용하고, Resources → WSL Integration에서 Ubuntu를 켭니다. 메뉴가 보이지 않으면 Docker를 Linux 컨테이너 모드로 전환하세요. <a href="https://docs.docker.com/desktop/features/wsl/" target="_blank" rel="noreferrer" className={LINK}>Docker의 WSL 연동 안내</a></p>
      <p className="leading-relaxed">이제 Ubuntu 터미널에서 curl과 HTTPS 서버를 확인하는 데 쓰는 인증서 묶음을 준비하세요. Docker 서버 버전이 보이면 연동이 준비된 상태입니다.</p>
      <TerminalCommand label="Ubuntu · curl과 CA 인증서 설치" command="sudo apt update && sudo apt install -y curl ca-certificates" />
      <TerminalCommand label="Ubuntu · Docker 연동 확인" command={LAB_DOCKER_CHECK} />
    </div>
  )
}

export function LearningLabSetup() {
  const [platform, setPlatform] = useState<'macos' | 'windows'>('macos')
  const [selectedFile, setSelectedFile] = useState('lab/scripts/install-tools.sh')
  const windows = platform === 'windows'

  return (
    <details className="mt-4 rounded-md border border-[var(--border-hairline)] px-3 text-sm text-[var(--ink-secondary)] sm:px-4">
      <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-[var(--ink-primary)]">로컬 실습 준비물</summary>
      <div className="space-y-3 border-t border-[var(--border-hairline)] py-3">
        <p className="leading-relaxed">웹 입문은 브라우저에서 바로 진행할 수 있습니다. 터미널에서 같은 실험을 하려면 아래 도구를 준비하세요.</p>
        <div role="group" aria-label="로컬 운영체제" className="flex gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-1 sm:w-fit">
          {(['macos', 'windows'] as const).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={platform === id}
              onClick={() => setPlatform(id)}
              className="min-h-10 flex-1 cursor-pointer rounded px-2.5 text-xs font-medium whitespace-nowrap hover:bg-[var(--bg-elevated)] aria-pressed:bg-[var(--bg-selection)] aria-pressed:text-[var(--ink-primary)] sm:px-3 sm:text-sm"
            >
              {id === 'macos' ? 'macOS' : 'Windows · WSL 2'}
            </button>
          ))}
        </div>
        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {PREPARATION.map(({ name, purpose }) => (
            <div key={name}>
              <dt className="inline font-medium text-[var(--ink-primary)]">{name}</dt>
              <dd className="ml-2 inline text-xs">{purpose}</dd>
            </div>
          ))}
        </dl>
        {windows ? <WindowsLabSetup /> : (
          <>
            <p className="leading-relaxed"><a href="https://docs.docker.com/desktop/setup/install/mac-install/" target="_blank" rel="noreferrer" className={LINK}>Docker Desktop</a>을 실행하고 <a href="https://kubernetes.io/docs/tasks/tools/install-kubectl-macos/" target="_blank" rel="noreferrer" className={LINK}>kubectl</a>을 준비하세요. k3d가 없으면 아래 설치 스크립트에서 쓸 <a href="https://brew.sh/" target="_blank" rel="noreferrer" className={LINK}>Homebrew</a>도 준비하세요. curl은 macOS 기본 도구입니다.</p>
            <TerminalCommand label="설치와 Docker 실행 상태 점검" command={LAB_PREFLIGHT} />
            <p className="leading-relaxed">Docker 서버 버전이 나오면 Docker 엔진이 실행 중입니다.</p>
          </>
        )}
        <p className="leading-relaxed">{windows ? '아래 명령을 복사해 Ubuntu 터미널에 붙여넣으세요.' : '아래 명령을 복사해 macOS 터미널에 붙여넣으세요.'} 홈 디렉터리에 실습 파일을 만들고 새 폴더로 이동합니다. 출력된 경로를 보관하면 다른 터미널에서도 같은 폴더를 열 수 있습니다.</p>
        <TerminalCommand label="실습 파일 만들기" command={LAB_CREATE_FILES} collapsible />
        <details className="rounded-md border border-[var(--border-hairline)] px-3">
          <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-[var(--ink-primary)]">필요한 파일만 복사</summary>
          <div className="space-y-2 pb-3">
            <label className="block">
              <span className="text-xs text-[var(--ink-secondary)]">실습 폴더에 저장할 경로</span>
              <select
                value={selectedFile}
                onChange={(event) => setSelectedFile(event.target.value)}
                className="mt-1 min-h-11 w-full min-w-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 font-mono-tech text-xs text-[var(--ink-primary)]"
              >
                {Object.keys(LAB_FILES).map((path) => <option key={path} value={path}>{path}</option>)}
              </select>
            </label>
            <TerminalCommand key={selectedFile} label={selectedFile} copyLabel={`${selectedFile} 내용 복사`} command={LAB_FILES[selectedFile]} />
          </div>
        </details>
        <p className="leading-relaxed">같은 터미널에서 실행하세요. 설치 스크립트는 {windows ? 'k3d와 kubectl 중 없는 도구만' : 'k3d가 없을 때만'} 설치합니다. 클러스터를 만든 뒤 Git의 배포 설정을 적용하는 Argo CD를 클러스터 안에 설치합니다.</p>
        <p className="leading-relaxed">로컬 포트 80, 443, 5050이 비어 있어야 합니다. 노드 세 개가 Ready가 되면 기본 웹앱을 배포합니다.</p>
        <TerminalCommand label="실습 클러스터 만들기" command={LAB_BOOTSTRAP} />
        <TerminalCommand label="기본 웹앱 배포" command={LAB_DEPLOY} />
        {windows && (
          <details>
            <summary className="min-h-9 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">Ubuntu에서 localhost 접속이 안 될 때</summary>
            <p className="leading-relaxed">Docker Desktop이 Windows에 공개한 포트로 요청할 수 있도록 아래 명령을 Windows PowerShell에서 실행하세요.</p>
            <TerminalCommand label="PowerShell · 기본 웹앱 요청" command={LAB_WINDOWS_REQUEST} />
            <TerminalCommand label="PowerShell · Preview 웹앱 요청" command={LAB_WINDOWS_PREVIEW_REQUEST} />
          </details>
        )}
        <a href={LAB_GUIDE_URL} download="k8s-local-lab.md" className={LINK}>로컬 실습 가이드 내려받기</a>
      </div>
    </details>
  )
}

export function LearningLabExercise({ step }: { step: number }) {
  const exercise = LOCAL_LESSONS[step]

  return (
    <details className="mt-5 border-t border-[var(--border-hairline)] pt-2 text-sm text-[var(--ink-secondary)]">
      <summary className="min-h-11 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">같은 실험을 로컬에서</summary>
      <p className="max-w-[65ch] leading-relaxed">{exercise.text}{step === 1 && ' 관찰을 마치면 Ctrl+C를 누릅니다.'}</p>
      {step === 3 && <a href={LAB_GUIDE_URL} download="k8s-local-lab.md" className={`mt-2 inline-block ${LINK}`}>Git 원격 저장소 연결 방법 내려받기</a>}
      <TerminalCommand key={exercise.label} label={exercise.label} command={exercise.command} />
      {step === 3 && (
        <>
          <p className="mt-3 max-w-[65ch] leading-relaxed">Git의 복제본 수가 2이고 Application이 Synced와 Healthy를 표시하면 실행하세요. 클러스터에서 4개로 바꾼 뒤 Argo CD가 2개로 되돌리는지 확인합니다. 관찰을 마치면 Ctrl+C를 누릅니다.</p>
          <TerminalCommand label="수동 변경 후 Git 기준 복구 관찰" command={`${LAB_SCALE_DRIFT} &&\n${LAB_PROD} get deployment demo-web -w`} />
        </>
      )}
    </details>
  )
}
