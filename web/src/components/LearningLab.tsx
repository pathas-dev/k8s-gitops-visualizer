import { useEffect, useState } from 'react'
import { Download, FolderGit2, Laptop, RotateCcw, Terminal } from 'lucide-react'
import {
  LAB_APPLY_ARGO_APP,
  LAB_ARGO_PASSWORD,
  LAB_ARGO_PORT_FORWARD,
  LAB_CHECK_NODES,
  LAB_CLUSTER_DOWN,
  LAB_CLUSTER_UP,
  LAB_DELETE_POD,
  LAB_DEPLOY,
  LAB_DOCKER_CHECK,
  LAB_GITOPS_UP,
  LAB_GIT_CLONE_AND_PUSH_3,
  LAB_GIT_REVERT_SCALE,
  LAB_KUBECTL,
  LAB_LOCAL_GIT_HOST,
  LAB_PROD,
  LAB_REQUEST,
  LAB_REQUEST_MULTI,
  LAB_SCALE_DRIFT,
  LAB_SCALE_YAML_TO_2,
  LAB_SCALE_YAML_TO_3,
  LAB_SNAPSHOT_EXPORT,
  LAB_SYNC_REFRESH,
  LAB_SYNC_STATUS,
  LAB_TOOL_CHECK,
  LAB_WINDOWS_REQUEST,
} from '../data/localLab'
import { LAB_CREATE_FILES, LAB_FILES, LAB_GUIDE_URL, downloadLabZip } from '../data/localLabFiles'
import { CodeBlock } from './CodeBlock'
import { TerminalCommand } from './TerminalCommand'

export type LabPlatform = 'macos' | 'windows'
export type LabWorkspaceMode = 'repo' | 'standalone'

const PLATFORM_KEY = 'k8s-viz-lab-platform'
const WORKSPACE_KEY = 'k8s-viz-lab-workspace'

export function readStoredPlatform(): LabPlatform {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(PLATFORM_KEY) === 'windows'
      ? 'windows'
      : 'macos'
  } catch {
    return 'macos'
  }
}

export function readStoredWorkspace(): LabWorkspaceMode {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(WORKSPACE_KEY) === 'standalone'
      ? 'standalone'
      : 'repo'
  } catch {
    return 'repo'
  }
}

export function saveLabPreference(key: 'platform' | 'workspace', value: string) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key === 'platform' ? PLATFORM_KEY : WORKSPACE_KEY, value)
    }
  } catch {
    // Ignore storage restrictions.
  }
}

const LINK = 'font-medium text-[var(--ink-blue-soft)] underline underline-offset-4'

const LAB_FILE_LANGUAGES = {
  yaml: 'YAML',
  sh: 'Shell',
  mjs: 'JavaScript',
  md: 'Markdown',
} as const

function ExerciseStep({
  index,
  title,
  note,
  command,
  expected,
}: {
  index: number
  title: string
  note?: string
  command: string
  expected?: string
}) {
  return (
    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-3">
      <div className="flex items-start gap-2">
        <span className="font-mono-tech mt-0.5 flex size-5 shrink-0 items-center justify-center rounded bg-[var(--bg-selection)] text-[11px] font-semibold text-[var(--ink-primary)]">
          {index}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-[var(--ink-primary)]">{title}</h4>
          {note && <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{note}</p>}
        </div>
      </div>
      <TerminalCommand label={title} command={command} showLabel={false} />
      {expected && (
        <p className="mt-2 rounded bg-[var(--bg-well)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <strong className="text-[var(--ink-green-soft)]">확인 포인트:</strong> {expected}
        </p>
      )}
    </div>
  )
}

export function LearningEnvBar({
  platform,
  workspace,
  onChangePlatform,
  onChangeWorkspace,
}: {
  platform: LabPlatform
  workspace: LabWorkspaceMode
  onChangePlatform: (next: LabPlatform) => void
  onChangeWorkspace: (next: LabWorkspaceMode) => void
}) {
  const [selectedFile, setSelectedFile] = useState('lab/cluster/k3d-config.yaml')
  const fileLanguage = Object.entries(LAB_FILE_LANGUAGES)
    .find(([extension]) => selectedFile.endsWith(`.${extension}`))?.[1]

  return (
    <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-3 text-sm text-[var(--ink-secondary)] sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            <Laptop aria-hidden="true" className="size-3.5 text-[var(--ink-blue)]" />
            내 실습 환경
          </span>
          <div role="group" aria-label="로컬 운영체제" className="flex gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5">
            {(['macos', 'windows'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={platform === id}
                onClick={() => onChangePlatform(id)}
                className="min-h-8 cursor-pointer rounded px-2.5 text-xs font-medium whitespace-nowrap hover:bg-[var(--bg-elevated)] aria-pressed:bg-[var(--bg-selection)] aria-pressed:text-[var(--ink-primary)]"
              >
                {id === 'macos' ? 'macOS' : 'Windows · WSL 2'}
              </button>
            ))}
          </div>
          <div role="group" aria-label="실습 폴더 위치" className="flex gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5">
            {([
              { id: 'repo', label: '저장소 폴더에서 실행' },
              { id: 'standalone', label: '웹만 보고 새 폴더 생성' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={workspace === opt.id}
                onClick={() => onChangeWorkspace(opt.id)}
                className="min-h-8 cursor-pointer rounded px-2.5 text-xs font-medium whitespace-nowrap hover:bg-[var(--bg-elevated)] aria-pressed:bg-[var(--bg-selection)] aria-pressed:text-[var(--ink-primary)]"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={downloadLabZip}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#7ca4cc]/45 bg-[#7ca4cc]/14 px-2.5 py-1 text-xs font-semibold text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/24"
          >
            <Download aria-hidden="true" className="size-3.5" />
            <span>lab 폴더(.zip) 내려받기</span>
          </button>
          <a href={LAB_GUIDE_URL} download="k8s-local-lab.md" className={LINK}>
            터미널 가이드(.md) 받기
          </a>
        </div>
      </div>

      <details className="mt-2.5 border-t border-[var(--border-hairline)] pt-2">
        <summary className="cursor-pointer py-1 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          개별 실습 파일 보기 · 클러스터 초기화/정리 명령
        </summary>
        <div className="mt-2 space-y-3">
          <div className="space-y-1.5">
            <label className="block">
              <span className="text-xs text-[var(--ink-muted)]">저장소 내 실습 파일 내용 확인</span>
              <select
                value={selectedFile}
                onChange={(event) => setSelectedFile(event.target.value)}
                className="font-mono-tech mt-1 min-h-10 w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 text-xs text-[var(--ink-primary)]"
              >
                {Object.keys(LAB_FILES).map((path) => (
                  <option key={path} value={path}>
                    {path}
                  </option>
                ))}
              </select>
            </label>
            <CodeBlock key={selectedFile} label={selectedFile} language={fileLanguage} code={LAB_FILES[selectedFile]} collapsible />
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-primary)]">
              <RotateCcw aria-hidden="true" className="size-3.5 text-[var(--ink-amber)]" />
              클러스터 전체 삭제 (예전 클러스터를 새로 만들거나 실습을 마칠 때)
            </p>
            <TerminalCommand label="실습 클러스터 삭제" command={LAB_CLUSTER_DOWN} />
          </div>
        </div>
      </details>
    </div>
  )
}

export function LearningClusterSetup({
  platform,
  workspace,
  clusterReady,
  onToggleReady,
}: {
  platform: LabPlatform
  workspace: LabWorkspaceMode
  clusterReady: boolean
  onToggleReady: () => void
}) {
  const windows = platform === 'windows'
  const [stepCount, setStepCount] = useState(1)

  useEffect(() => {
    setStepCount(workspace === 'standalone' ? 4 : 3)
  }, [workspace])

  let idx = 1

  return (
    <div className="mt-5 space-y-3">
      <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
        <div className="font-semibold text-[var(--ink-primary)]">이번 단계에서 만드는 로컬 클러스터 구조</div>
        <div className="font-mono-tech mt-2 grid gap-2 sm:grid-cols-3">
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-2.5">
            <div className="text-[var(--ink-blue-soft)]">1. Docker + k3d LoadBalancer</div>
            <div className="mt-1 text-[var(--ink-muted)]">내 PC 포트 80(웹) · 30080(로컬 Git)</div>
          </div>
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-2.5">
            <div className="text-[var(--ink-green-soft)]">2. Control Plane (server-0)</div>
            <div className="mt-1 text-[var(--ink-muted)]">API Server · Scheduler · Controller · Traefik</div>
          </div>
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-2.5">
            <div className="text-[var(--ink-sand-soft)]">3. Worker Nodes (agent-0, 1)</div>
            <div className="mt-1 text-[var(--ink-muted)]">실제 앱 Pod가 배치되고 실행되는 노드</div>
          </div>
        </div>
      </div>

      {windows && (
        <details className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-rail)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
          <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
            Windows 사용자 사전 준비 (WSL 2 Ubuntu + Docker Desktop)
          </summary>
          <div className="mt-2 space-y-2">
            <p>관리자 PowerShell에서 Ubuntu를 설치하고, Docker Desktop Settings → Resources → WSL Integration에서 Ubuntu를 켜세요.</p>
            <TerminalCommand language="PowerShell" label="Ubuntu 설치" command="wsl --install -d Ubuntu" />
            <TerminalCommand label="Ubuntu · 필수 패키지 및 Docker 연결 확인" command={`sudo apt update && sudo apt install -y curl ca-certificates git &&\n${LAB_DOCKER_CHECK}`} />
          </div>
        </details>
      )}

      <div className="space-y-3">
        {workspace === 'standalone' && (
          <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <span className="font-mono-tech mt-0.5 flex size-5 shrink-0 items-center justify-center rounded bg-[var(--bg-selection)] text-[11px] font-semibold text-[var(--ink-primary)]">
                  {idx++}
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-semibold text-[var(--ink-primary)]">실습 폴더(.zip) 내려받고 압축 풀기</h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    버튼을 눌러 <code>k8s-gitops-lab.zip</code>(전체 <code>lab/</code> 스크립트·매니페스트 포함, 실행 권한 포함)을 내려받은 뒤 아래 명령으로 풀고 이동하세요.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={downloadLabZip}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[#7ca4cc]/45 bg-[#7ca4cc]/16 px-3 py-1.5 text-xs font-semibold text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/26"
              >
                <Download aria-hidden="true" className="size-3.5" />
                <span>k8s-gitops-lab.zip 내려받기</span>
              </button>
            </div>
            <TerminalCommand
              label="압축 해제 및 실습 폴더 이동"
              command={'unzip -o ~/Downloads/k8s-gitops-lab.zip -d "$HOME" &&\ncd "$HOME/k8s-gitops-lab"'}
            />
            <details className="mt-2 border-t border-[var(--border-hairline)] pt-2 text-xs text-[var(--ink-secondary)]">
              <summary className="cursor-pointer py-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
                또는 zip 없이 터미널 명령으로 파일 직접 생성하기
              </summary>
              <TerminalCommand label="터미널 명령으로 폴더 생성" command={LAB_CREATE_FILES} collapsible />
            </details>
          </div>
        )}

        <ExerciseStep
          index={idx++}
          title="필수 도구 및 Docker 실행 확인"
          note={
            workspace === 'repo'
              ? '저장소 루트 폴더(k8s-gitops-visualizer)로 이동해 Docker Desktop이 켜져 있는지 확인하세요. k3d·kubectl이 없으면 다음 단계 스크립트가 설치합니다.'
              : 'Docker Desktop이 실행 중인지 먼저 확인하세요.'
          }
          command={LAB_TOOL_CHECK}
          expected="Docker Server 버전이 출력되면 준비 완료입니다. 오류가 나면 Docker Desktop 앱을 먼저 실행하세요."
        />

        <ExerciseStep
          index={idx++}
          title="k3d 기본 클러스터 생성 (3노드 + Traefik)"
          note="빠진 도구(k3d/kubectl)만 설치하고 1 server + 2 agent 클러스터를 띄웁니다. Argo CD는 5단계에서 설치하므로 약 30초면 끝납니다."
          command={LAB_CLUSTER_UP}
          expected="'=== Kubernetes 기본 클러스터 준비 완료 ==='가 출력됩니다. 예전 설정으로 만든 클러스터가 이미 있다면 ./lab/scripts/cluster-down.sh 후 다시 실행하세요."
        />

        <ExerciseStep
          index={idx++}
          title="클러스터 노드 3개 Ready 확인"
          note="kubectl --context k3d-k8s-gitops-lab 로 실습 클러스터에 직접 말을 걸어 상태를 확인합니다."
          command={LAB_CHECK_NODES}
          expected="server-0, agent-0, agent-1 세 노드의 STATUS가 모두 Ready로 보입니다."
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
        <span>총 {stepCount}개 확인이 끝났으면 아래 버튼을 눌러 체크한 뒤 2단계로 넘어가세요.</span>
        <button
          type="button"
          aria-pressed={clusterReady}
          onClick={onToggleReady}
          className={`min-h-9 cursor-pointer rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
            clusterReady
              ? 'border-[#6ca88e]/50 bg-[#6ca88e]/16 text-[var(--ink-green-soft)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:bg-[var(--bg-selection)]'
          }`}
        >
          {clusterReady ? '클러스터 준비 완료됨 ✓' : '클러스터 3노드 Ready 확인 완료'}
        </button>
      </div>
    </div>
  )
}

export function LearningLabExercise({
  step,
  platform,
  workspace,
}: {
  step: number
  platform: LabPlatform
  workspace: LabWorkspaceMode
}) {
  const folderHint = workspace === 'standalone' ? '~/k8s-gitops-lab' : '프로젝트 저장소 루트'

  return (
    <section
      aria-label="내 터미널에서 따라 하기"
      className="mt-6 space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3.5 text-sm text-[var(--ink-secondary)] sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
          <Terminal aria-hidden="true" className="size-4 text-[var(--ink-green)]" />
          <span>내 터미널에서 그대로 따라 치기</span>
        </div>
        <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
          작업 위치: {folderHint} · context: k3d-k8s-gitops-lab
        </span>
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <ExerciseStep
            index={1}
            title="Kustomize로 기본 웹앱(demo-web) 배포하기"
            note="demo-prod 네임스페이스를 만들고 base/와 overlays/prod를 합쳐 Deployment(replicas: 2), Service, Ingress를 한 번에 적용합니다."
            command={LAB_DEPLOY}
            expected="deployment/demo-web successfully rolled out 메시지와 함께 Pod 2개(Running), Service, Ingress가 보입니다."
          />
          <ExerciseStep
            index={2}
            title="HTTP 요청 4번 보내서 Pod 분산 응답 확인하기"
            note="내 PC → k3d 로드밸런서(:80) → Traefik Ingress → Service → 서로 다른 2개 Pod로 요청이 전달되는지 Hostname으로 확인합니다."
            command={LAB_REQUEST_MULTI}
            expected="demo-web-... 로 시작하는 서로 다른 Pod 이름 2개가 번갈아 출력됩니다."
          />
          {platform === 'windows' && (
            <details className="rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-2.5 text-xs">
              <summary className="cursor-pointer font-medium text-[var(--ink-blue-soft)]">
                Ubuntu에서 127.0.0.1 접속이 안 될 때 (PowerShell 실행)
              </summary>
              <TerminalCommand language="PowerShell" label="기본 웹앱 요청" command={LAB_WINDOWS_REQUEST} />
            </details>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <ExerciseStep
            index={1}
            title="실행 중인 Pod 하나를 강제로 삭제하고 복구 관찰하기"
            note="첫 번째 Pod를 삭제한 뒤 곧바로 Pod 목록 변화를 감시(-w)합니다. 관찰을 마치면 Ctrl+C를 누르세요."
            command={`${LAB_DELETE_POD} &&\n${LAB_PROD} get pods -l app=demo-web -w`}
            expected="삭제한 Pod는 Terminating이 되고, ReplicaSet이 즉시 새 Pod(ContainerCreating → Running)를 띄워 2개를 복구합니다."
          />
          <ExerciseStep
            index={2}
            title="컨트롤러가 기록한 자가치유 이벤트 확인하기"
            note="누가 새 Pod를 만들었는지 Kubernetes 이벤트 로그에서 확인합니다."
            command={`${LAB_PROD} get events --sort-by=.lastTimestamp | tail -n 10`}
            expected="replicaset-controller의 SuccessfulCreate 이벤트와 kubelet의 Started 이벤트를 볼 수 있습니다."
          />
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <ExerciseStep
            index={1}
            title="overlay YAML의 replicas를 3으로 바꾸고 적용하기"
            note="patch-replicas.yaml 파일의 replicas를 3으로 덮어쓴 뒤 kubectl apply -k로 선언형 변경을 반영합니다."
            command={LAB_SCALE_YAML_TO_3}
            expected="READY가 3/3으로 표시되고 Pod가 3개로 늘어납니다."
          />
          <ExerciseStep
            index={2}
            title="다음 Argo CD 실습을 위해 replicas를 다시 2로 되돌리기"
            note="Git 기본 선언(replicas: 2)과 맞추기 위해 파일과 클러스터를 2개로 복원해 둡니다."
            command={LAB_SCALE_YAML_TO_2}
            expected="READY가 2/2로 정리됩니다."
          />
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3">
          <ExerciseStep
            index={1}
            title="클러스터에 로컬 Git 서버 + Argo CD 설치하기"
            note="GitHub 계정 없이도 git push → Argo CD 자동 배포를 체험할 수 있도록 local-git 네임스페이스에 로컬 Git 서버(:30080)를 띄우고, Argo CD(폴링 15초)를 설치합니다."
            command={LAB_GITOPS_UP}
            expected="'=== GitOps 실습 환경 준비 완료 ==='가 출력됩니다. 최초 실행 시 이미지 다운로드로 1~2분 걸릴 수 있습니다."
          />
          <ExerciseStep
            index={2}
            title="Argo CD Application 등록하고 Synced · Healthy 확인하기"
            note="로컬 Git 서버의 main 브랜치(lab/gitops/overlays/prod)를 추적하는 Application(demo-prod)을 등록합니다. Synced / Healthy가 되면 Ctrl+C로 나옵니다."
            command={LAB_APPLY_ARGO_APP}
            expected="NAME: demo-prod, SYNC STATUS: Synced, HEALTH STATUS: Healthy 가 표시됩니다."
          />
          <ExerciseStep
            index={3}
            title="수동 kubectl scale(Drift) 시 Argo CD Self-Heal 관찰하기"
            note="Git을 거치지 않고 클러스터만 4개로 늘리면, selfHeal: true 정책을 가진 Argo CD가 15초 내에 Git 기준(2개)으로 되돌립니다. 관찰 후 Ctrl+C."
            command={`${LAB_SCALE_DRIFT} &&\n${LAB_PROD} get deployment demo-web -w`}
            expected="잠깐 4개로 늘었다가 Argo CD가 개입해 다시 2/2로 줄어듭니다."
          />
          <ExerciseStep
            index={4}
            title="실제 Git 커밋 & 푸시로 replicas를 3으로 배포하기"
            note={`로컬 Git 서버(${LAB_LOCAL_GIT_HOST})를 클론해 patch-replicas.yaml을 3으로 수정·커밋·푸시합니다.`}
            command={`${LAB_GIT_CLONE_AND_PUSH_3}\n${LAB_SYNC_REFRESH}\n${LAB_PROD} get deployment demo-web -w`}
            expected="refresh 직후 Argo CD가 새 커밋을 가져와 demo-web을 3/3으로 확장합니다. 확인 후 Ctrl+C를 누르세요."
          />
          <ExerciseStep
            index={5}
            title="Git Revert로 2개로 선언형 롤백하기"
            note="방금 푸시한 커밋을 git revert로 되돌려 클러스터가 다시 2/2로 돌아오는지 확인합니다."
            command={`${LAB_GIT_REVERT_SCALE} &&\n${LAB_SYNC_REFRESH} &&\n${LAB_SYNC_STATUS}`}
            expected="Argo CD 상태가 Synced · Healthy를 유지하면서 Pod 수가 2개로 돌아옵니다."
          />

          <details className="rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-3 text-xs leading-relaxed">
            <summary className="cursor-pointer font-semibold text-[var(--ink-primary)]">
              <FolderGit2 aria-hidden="true" className="mr-1.5 inline size-3.5 text-[var(--ink-blue)]" />
              선택 사항: Argo CD 웹 UI 열기 &amp; GitHub 저장소로 바꾸는 법
            </summary>
            <div className="mt-2 space-y-2">
              <p>Argo CD 웹 콘솔을 브라우저에서 보고 싶다면 초기 admin 비밀번호를 확인한 뒤 포트 포워딩을 켜고 <code>https://localhost:8080</code>에 접속하세요.</p>
              <TerminalCommand label="Argo CD 초기 admin 비밀번호 확인" command={LAB_ARGO_PASSWORD} />
              <TerminalCommand label="Argo CD 웹 UI 포트 포워딩" command={LAB_ARGO_PORT_FORWARD} />
              <p>나중에 본인 GitHub 저장소를 쓰고 싶다면 <code>lab/gitops/argocd/application-prod.yaml</code>의 <code>spec.source.repoURL</code>만 GitHub 저장소 주소로 바꿔 <code>{LAB_KUBECTL} apply -f</code> 하세요.</p>
            </div>
          </details>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3">
          <ExerciseStep
            index={1}
            title="현재 실제 클러스터 상태를 JSON 스냅샷으로 저장해 3D로 보기"
            note="방금 구축한 demo-prod 클러스터를 JSON으로 내보낸 뒤, 상단 [시나리오] → 우측 상단 [스냅샷] 버튼으로 열어 2D/3D 토폴로지로 직접 탐색해 보세요."
            command={LAB_SNAPSHOT_EXPORT}
            expected="lab/snapshots/live-prod.json 파일이 생성됩니다."
          />
          <ExerciseStep
            index={2}
            title="실습을 완전히 종료하고 리소스 정리하기 (필요할 때만)"
            note="계속 [시나리오] 탭의 실전 실습을 이어가려면 삭제하지 말고 그대로 두세요."
            command={LAB_CLUSTER_DOWN}
            expected="k3d 클러스터와 컨테이너·볼륨이 깔끔하게 삭제됩니다."
          />
        </div>
      )}
    </section>
  )
}
