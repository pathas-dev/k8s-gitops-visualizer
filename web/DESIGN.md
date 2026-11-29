# Impeccable Design System — K8s · GitOps 3D Visualizer

## 1. Aesthetic Direction: Precision Architectural Telemetry

이 애플리케이션은 **Kubernetes 제어 평면과 GitOps 동기화 루프를 다루는 건축적 텔레메트리 콘솔**입니다. 흔한 AI 생성 대시보드 패턴(네온 시안-인디고 그라데이션, 카드 안의 중첩 카드, 무채색 `#000` 배경, 획일적인 `Inter` 기본 폰트, 불필요한 발광 그림자)을 배제하고, 다음 원칙으로 UI와 3D 공간을 설계합니다.

- **Obsidian Mineral Depth (틴트된 무채색)**: 순수 블랙/그레이 대신 차가운 미네랄 블루-그라파이트 색조(Hue `245°–250°`)를 띤 OKLCH 표면 토큰을 사용합니다.
- **Architectural Framing over Card Soup**: 부유하는 둥근 유리 카드를 겹쳐 쌓는 대신, 상단 52px 커맨드 바 · 좌측 시나리오 레일 · 우측 리소스 인스펙터 레일을 `1px` 헤어라인 경계선과 리세스드 웰(recessed well)로 정갈하게 구획합니다.
- **Intentional Signal Accent**: 색상 채도는 오직 상태(Synced, Syncing, Drift, Degraded, Terminating)와 엣지 흐름(GitOps, Traffic, Owns)을 읽는 데만 집중합니다.

---

## 2. OKLCH Color System

| Token | OKLCH Value | Hex Approx | Role |
|---|---|---|---|
| `--bg-void` | `oklch(0.175 0.008 255)` | `#111317` | 3D 캔버스 및 앱 최하단 베이스 |
| `--bg-rail` | `oklch(0.205 0.008 255 / 0.94)` | `#16191f` | 도킹 레일 및 커맨드 바 반투명 배경 |
| `--bg-elevated` | `oklch(0.245 0.009 255)` | `#1f242c` | 활성 항목, 툴바 버튼, 팝오버 표면 |
| `--bg-well` | `oklch(0.155 0.007 255)` | `#0e1014` | YAML 코드·CLI 커맨드·이벤트 로그 리세스드 웰 |
| `--border-hairline` | `oklch(0.36 0.008 255 / 0.55)` | — | 기본 1px 구조 구분선 |
| `--border-strong` | `oklch(0.50 0.012 255 / 0.72)` | — | 호버·포커스·활성 경계선 |
| `--ink-primary` | `oklch(0.945 0.005 255)` | `#eceff4` | 제목 및 핵심 본문 (눈부심 없는 알라바스터) |
| `--ink-secondary` | `oklch(0.765 0.010 255)` | `#adb5c2` | 설명문, 보조 메타데이터 |
| `--ink-muted` | `oklch(0.63 0.010 255)` | `#848e9e` | 섹션 캡션, 타임스탬프, 비활성 레이블 |
| `--accent-signal` | `oklch(0.71 0.068 242)` | `#7ca4cc` | 포커스 링, 활성 스텝 트랙, 주요 신호 강조 |
| `--status-synced` | `oklch(0.69 0.068 164)` | `#6ca88e` | 정상 동기화 (Synced · Healthy) |
| `--status-syncing` | `oklch(0.71 0.068 242)` | `#7ca4cc` | 진행 중 (Progressing · Syncing) |
| `--status-drift` | `oklch(0.73 0.088 78)` | `#c89f5d` | 수동 드리프트 (OutOfSync · Drift) |
| `--status-degraded` | `oklch(0.65 0.095 16)` | `#c97074` | 장애·프로브 실패 (Degraded) |
| `--status-terminating` | `oklch(0.58 0.062 10)` | `#a66d74` | 종료 중인 워크로드 (Terminating) |
| `--edge-gitops` | `oklch(0.71 0.068 242)` | `#7ca4cc` | Git -> Argo CD -> Workload 제어 흐름 |
| `--edge-traffic` | `oklch(0.69 0.068 164)` | `#6ca88e` | Ingress -> Service -> Pod 데이터 트래픽 |
| `--edge-owns` | `oklch(0.72 0.042 75)` | `#b3a188` | Deployment -> ReplicaSet -> Pod 소유 계층 (매트 스톤/웜 샌드) |

---

## 3. Typography & Rhythm

- **Display / Headings (`--font-display`)**: `Space Grotesk`, `Pretendard Variable`, sans-serif — 기하학적 아키텍처 타이틀과 영문/숫자 헤딩에 적용.
- **UI & Korean Prose (`--font-sans`)**: `Pretendard Variable`, `Pretendard`, `-apple-system`, sans-serif — 한글 시나리오 설명 및 버튼 레이블 가독성 최적화.
- **Telemetry & Code (`--font-mono`)**: `JetBrains Mono`, `ui-monospace`, monospace — YAML 매니페스트, CLI 명령, 이벤트 스트림, 스텝 카운터.
- **Tabular Numerals**: 모든 카운터(`STEP 01/04`, `Replicas 2/2`, YAML 줄 번호, 이벤트 타임스탬프)는 `font-variant-numeric: tabular-nums`를 적용해 재생 중 자간 흔들림을 방지합니다.

---

## 4. Spatial Shell & Responsive Architecture

1. **Top Command Bar**:
   - `640px` 이상은 높이 `52px`의 한 줄이고, 좁은 화면에서는 조작 버튼과 화면 전환 탭이 각각 한 줄을 사용합니다. 모바일 버튼과 탭의 터치 영역은 최소 `44px`입니다.
   - 좌측: 레일 토글, 기하학 마크, 앱 워드마크, 현재 모드 배지(`Simulation` / `Live Replay` / `Sandbox Modified`).
   - 중앙(`lg+`): 활성 노드/레디 파드 텔레메트리 요약 및 Argo CD 상태 인디케이터.
   - 우측: 3D 레이어 토글(`GitOps`, `Traffic`, `Owns`, `Labels`), 카메라 프리셋(`ISO`, `TOP`, `CTRL`, `WORK`), JSON 스냅샷 업로드, 인스펙터 토글.
2. **Left Scenario Rail (`18.5rem`)**:
   - 상단 카테고리 필터 + 스크롤 가능한 헤어라인 분할 시나리오 목록(활성 시나리오 2px 좌측 시그널 바 표시).
   - 하단 엣지 범례 및 단축키 힌트. `< lg` 뷰포트에서는 슬라이드 오버 드로어로 동작.
3. **Right Inspector Rail (`22rem`)**:
   - 선택 리소스 헤더, 상태 배지, 메타 칩(`Replicas`, `Tag`, `Metrics`), **Interactive Sandbox 조작 바**(Pod 장애 주입 / Scale Drift 주입 / Argo CD Self-Heal), 구문 강조된 Manifest YAML 웰, Cluster Events 스트림 웰.
4. **Bottom CLI & Timeline Console Dock**:
   - 열려 있는 좌우 레일 폭에 맞춰 동적으로 좌우 여백을 계산하며, 스텝 제목 · 재생/속도 제어 · 설명 · 복사 가능한 CLI 커맨드 · 클릭 가능한 세그먼트 진행 트랙을 제공합니다.

---

## 5. 3D PBR & Motion Rules

- **Procedural Studio Lighting**: 외부 네트워크 HDR 요청 없이 `<Environment resolution={256} frames={1}>` 내 `<Lightformer>` 소프트박스 3개(천정 쿨 화이트, 좌측 스카이 림, 우측 웜 샌드 반사)로 무광 아노다이징 금속과 반투명 Pod 외피 질감을 표현합니다.
- **Resource Silhouettes**: Git은 커밋 분기, Argo CD는 순환 화살표, Ingress는 진입 관문, HTTPRoute는 분기 통로, Service는 중앙 포트를 가진 분배 허브로 표현합니다. Deployment는 리비전 랙, ReplicaSet은 동일 모듈 묶음, Pod는 컨테이너를 감싼 반투명 외피, HPA는 임계선과 증감 표시가 있는 게이지, ConfigMap은 키-값이 새겨진 설정 판으로 표현합니다.
- **Motion Discipline**: 바운스/탄성 이징(elastic/bounce)을 금지하고, 부드러운 감속 큐빅 보간(`cubic-bezier(0.22, 1, 0.36, 1)`)과 절제된 상태 펄스만 사용합니다.
