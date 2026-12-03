'use client';
import { useEffect, useRef, useState, useMemo } from 'react';
import { dateKey } from '@/lib/ledger/format';
import {
  clock,
  elapsedMs,
  initialLiveState,
  LIVE_KEY,
  pauseSession,
  readLiveState,
  resumeSession,
  sessionMinutes,
  startSession,
  type HuntPrefill,
  type LiveState,
} from './session';
import {
  notificationsSupported,
  showNotification,
  playVoice,
  voiceLines,
  type VoiceKind,
  startTicker,
  unlockSound,
} from './notify';
import { useScreenCapture } from './capture/useScreenCapture';
import { ScreenWatch } from './ScreenWatch';
import { LiveGuide } from './LiveGuide';
import './live.css';

/**
 * 사냥 기록 화면 맨 위의 재획 타이머. 세션 시간, 화면 공유 감지(버프·야누스·룬·동꼽),
 * 메소·조각 스냅샷을 다루고, 끝내면 같은 화면의 기록 입력칸을 채우도록 onFinish로 넘긴다.
 */
export function LivePanel({ onFinish }: { onFinish: (prefill: HuntPrefill) => void }) {
  const capture = useScreenCapture();
  const [state, setState] = useState<LiveState>(initialLiveState);
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [alert, setAlert] = useState('');
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const stateRef = useRef(state);

  // 저장된 세션은 브라우저에서만 읽을 수 있어 첫 렌더 뒤에 불러온다.
  useEffect(() => {
    const timer = setTimeout(() => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(LIVE_KEY);
      } catch {}
      setState(readLiveState(saved));
      setPermission(notificationsSupported() ? Notification.permission : 'unsupported');
      setLoaded(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    stateRef.current = state;
    if (!loaded) return;
    try {
      localStorage.setItem(LIVE_KEY, JSON.stringify(state));
    } catch {}
  }, [loaded, state]);

  const session = state.session;
  const running = session && session.pausedAt === null;

  useEffect(() => {
    if (!session) return;
    return startTicker(() => setNow(Date.now()));
  }, [session]);

  useEffect(() => {
    if (!loaded || !session) return;
    const original = document.title;
    const shown = `${running ? '▶' : '⏸'} ${clock(elapsedMs(session, now))} · 재획`;
    document.title = shown;
    return () => {
      // 다른 화면으로 이동해 제목이 이미 바뀌었으면 건드리지 않는다.
      if (document.title === shown) document.title = original;
    };
  }, [loaded, session, running, now]);

  const update = (next: Partial<LiveState>) => setState((s) => ({ ...s, ...next }));
  // 감지 루프가 매번 다시 시작하지 않도록 켜짐 값이 바뀔 때만 새 객체를 만든다.
  const auto = useMemo(
    () => ({ buff: state.autoBuff, janus: state.autoJanus, rune: state.autoRune }),
    [state.autoBuff, state.autoJanus, state.autoRune],
  );

  function ring(kind: VoiceKind) {
    setAlert(voiceLines[kind]);
    // 무음 모드면 소리 없이 화면 팝업으로만, 아니면 지금처럼 음성으로만 알린다.
    if (stateRef.current.silent) showNotification('재획 타이머', voiceLines[kind]);
    else if (stateRef.current.sound) void playVoice(kind, stateRef.current.volume);
  }

  function begin() {
    unlockSound();
    const started = Date.now();
    setNow(started);
    update({ session: startSession(started), readings: {}, crops: {} });
    // 화면 공유 창은 사용자의 클릭 안에서만 열 수 있어 같은 클릭에서 바로 연다.
    if (!capture.active) void capture.start();
  }

  function finish() {
    if (!session) return;
    const prefill: HuntPrefill = {
      date: dateKey(new Date(session.startedAt)),
      minutes: sessionMinutes(session, Date.now()),
      ...state.readings,
    };
    if (!confirm(`재획을 끝내고 아래 기록 입력칸에 ${prefill.minutes}분으로 채울까요?`)) return;
    update({ session: null, readings: {}, crops: {} });
    capture.stop();
    onFinish(prefill);
  }

  return (
    <section className="live-page" aria-label="재획 타이머" onPointerDown={unlockSound}>
      {alert && (
        <p className="live-alert" role="alert">
          {alert}
          <button type="button" onClick={() => setAlert('')}>
            확인
          </button>
        </p>
      )}

      <section className="live-card live-session live-area-session" aria-label="재획 세션">
        <span className="live-label">
          {session ? (running ? '사냥 중' : '일시정지') : '재획 세션'}
          {capture.active ? ' · 화면 공유 중' : ''}
        </span>
        <strong className="live-clock" aria-live="off">
          {clock(session ? elapsedMs(session, now) : 0)}
        </strong>
        {session && (
          <small className="live-sub">
            {new Date(session.startedAt).toLocaleTimeString('ko-KR', {
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            시작
          </small>
        )}
        <div className="live-actions">
          {!session && (
            <button type="button" className="live-primary" onClick={begin}>
              재획 시작
            </button>
          )}
          {session && !capture.active && (
            <button type="button" onClick={() => void capture.start()}>
              게임 화면 공유
            </button>
          )}
          {session && running && (
            <button
              type="button"
              onClick={() => update({ session: pauseSession(session, Date.now()) })}
            >
              일시정지
            </button>
          )}
          {session && !running && (
            <button
              type="button"
              onClick={() => update({ session: resumeSession(session, Date.now()) })}
            >
              다시 시작
            </button>
          )}
          {session && (
            <>
              <button type="button" className="live-primary" onClick={finish}>
                끝내고 기록하기
              </button>
              <button
                type="button"
                className="live-quiet"
                onClick={() => {
                  if (!confirm('기록하지 않고 세션을 지울까요?')) return;
                  update({ session: null, readings: {}, crops: {} });
                  capture.stop();
                }}
              >
                취소
              </button>
            </>
          )}
          <LiveGuide />
        </div>
        <p className="live-note">
          재획 시작을 누르면 화면 공유 창이 열려요. 메이플스토리 창을 골라 주세요. 끝내면 아래 기록
          입력칸에 날짜·시간과 읽어 둔 메소·조각이 채워져요.
        </p>
      </section>

      <ScreenWatch
        capture={capture}
        watchers={state.watchers}
        onWatchers={(watchers) => update({ watchers })}
        readings={state.readings}
        onReading={(next) => setState((s) => ({ ...s, readings: { ...s.readings, ...next } }))}
        crops={state.crops}
        idle={state.idle}
        onIdle={(idle) => update({ idle })}
        auto={auto}
        onAuto={(kind, on) =>
          update(
            kind === 'rune'
              ? { autoRune: on }
              : kind === 'janus'
                ? { autoJanus: on }
                : { autoBuff: on },
          )
        }
        hunting={!!running}
        onCrop={(side, crop) => setState((s) => ({ ...s, crops: { ...s.crops, [side]: crop } }))}
        onAlert={ring}
      />

      <section className="live-card live-area-sound" aria-labelledby="live-sound">
        <h2 id="live-sound">음성 알림</h2>
        <div className="live-sound">
          <label className="live-check">
            <input
              type="checkbox"
              checked={state.sound}
              disabled={state.silent}
              onChange={(e) => update({ sound: e.target.checked })}
            />
            음성
          </label>
          <label className="live-check">
            <input
              type="checkbox"
              checked={state.silent}
              disabled={permission === 'unsupported'}
              onChange={async (e) => {
                const on = e.target.checked;
                update({ silent: on });
                // 처음 켤 때 팝업 허용을 묻는다.
                if (on && notificationsSupported() && Notification.permission === 'default')
                  setPermission(await Notification.requestPermission());
              }}
            />
            무음 모드(화면 팝업)
          </label>
          <label className="live-volume">
            볼륨
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={state.volume}
              disabled={!state.sound || state.silent}
              onChange={(e) => update({ volume: Number(e.target.value) })}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              unlockSound();
              void playVoice('buff', state.volume);
            }}
          >
            음성 듣기
          </button>
        </div>
        <p className="live-note">
          {!state.silent
            ? '무음 모드를 켜면 소리 대신 화면 오른쪽 아래에 팝업이 떠요(닫을 때까지 남아요).'
            : permission === 'granted'
              ? '무음 모드: 소리 없이 팝업으로 알려요. 게임을 전체 화면으로 하면 윈도우가 팝업을 숨길 수 있어요.'
              : permission === 'denied'
                ? '팝업 알림이 차단돼 있어요. 주소창 왼쪽 아이콘 → 사이트 설정에서 알림을 허용해 주세요.'
                : '팝업 알림을 허용해야 무음 모드 알림이 떠요.'}{' '}
          이 탭은 닫지 말고 열어 두세요.
        </p>
        <p className="live-note live-credit">
          알림 음성은 Supertone의{' '}
          <a href="https://huggingface.co/Supertone/supertonic-3" target="_blank" rel="noreferrer">
            Supertonic 3
          </a>{' '}
          고정 음성으로 AI가 만든 음성이에요. 실제 사람의 녹음이 아니에요. (모델 라이선스:
          BigScience Open RAIL-M)
        </p>
      </section>
    </section>
  );
}
