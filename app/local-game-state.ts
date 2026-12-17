"use client";
import { localId } from "@/lib/local-id";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { idleClockUpdate, initialState, settleOnScreen, skipTo, type State } from "@/lib/game";
import { parseBundle, type Profile, type SaveBundle } from "@/lib/save-format";
import { journeyNotice } from "@/lib/journey";
import { sound, soundEvents } from "@/lib/sound";
import { parseBackupReadResponse, parseBackupWriteResponse } from "@/lib/backup-api";
import { errorMessage } from "@/lib/external-input";
import { testPresets, testPresetState, type TestPreset } from "@/lib/test-presets";

export const SAVE_KEY = "starlit-guild-v4";
export const LEASE_KEY = SAVE_KEY + "-tab";
export const FIVE_MINUTES = 300000;
export type CloudCopy = { bundle: SaveBundle; at: number };
type BackupRead = ReturnType<typeof parseBackupReadResponse>;

export function newProfile(test = false, preset?: TestPreset): Profile {
  return {
    id: localId(),
    name: preset
      ? testPresets.find((p) => p.id === preset)?.name || "テスト用の冒険"
      : test
        ? "テスト用の冒険"
        : "新しい冒険",
    test,
    state: preset ? testPresetState(preset, Date.now()) : initialState(Date.now()),
  };
}
export function freshBundle(): SaveBundle {
  const profile = newProfile();
  return {
    format: 4,
    deviceId: localId(),
    active: profile.id,
    profiles: [profile],
    serial: 0,
    sound: true,
    cloudAt: 0,
  };
}
function readableCloudCopies(data: BackupRead) {
  const copies: CloudCopy[] = [];
  for (const copy of data.backups) {
    try {
      copies.push({ bundle: parseBundle(copy.bundle), at: copy.at });
    } catch {
      /* An incompatible backup stays on the server. */
    }
  }
  return copies;
}
export function celebrate(
  before: Parameters<typeof journeyNotice>[0],
  after: Parameters<typeof journeyNotice>[1],
) {
  if (document.visibilityState !== "visible") return;
  const notice = journeyNotice(before, after);
  if (notice)
    toast.success(notice.title, {
      description: notice.description,
      duration: 4500,
      id: "journey-moment",
    });
}
export function useLocalGameState() {
  const [bundle, setBundle] = useState<SaveBundle | null>(null),
    [clock, setClock] = useState(0),
    [error, setError] = useState(""),
    [cloudError, setCloudError] = useState(""),
    [cloudBusy, setCloudBusy] = useState(false),
    [copies, setCopies] = useState<CloudCopy[]>([]),
    [otherTab, setOtherTab] = useState(false),
    [saved, setSaved] = useState(0);
  const currentRef = useRef<SaveBundle | null>(null),
    tabIdRef = useRef(""),
    ownerRef = useRef(false),
    busyRef = useRef(false),
    lastAttemptRef = useRef(0),
    mountedRef = useRef(false);
  return {
    bundle,
    setBundle,
    clock,
    setClock,
    error,
    setError,
    cloudError,
    setCloudError,
    cloudBusy,
    setCloudBusy,
    copies,
    setCopies,
    otherTab,
    setOtherTab,
    saved,
    setSaved,
    currentRef,
    tabIdRef,
    ownerRef,
    busyRef,
    lastAttemptRef,
    mountedRef,
  };
}
export type LocalGameState = ReturnType<typeof useLocalGameState>;

export function useLocalPersistence(state: LocalGameState) {
  const { currentRef, ownerRef, setBundle, setSaved, setError } = state;
  // Clock-only ticks update the live profile without publishing new game content.
  const pendingSave = useRef(false);
  const publish = useCallback(
    (bundle: SaveBundle) => {
      currentRef.current = bundle;
      pendingSave.current = true;
      // Keep the rendered profile stable when only the live save clocks advance.
      setBundle({ ...bundle, profiles: bundle.profiles.map((profile) => ({ ...profile })) });
    },
    [currentRef, setBundle],
  );
  const persist = useCallback(
    (mode: "periodic" | "immediate" = "immediate") => {
      const bundle = currentRef.current;
      if (!bundle || !ownerRef.current || (mode === "periodic" && !pendingSave.current)) return;
      try {
        bundle.serial++;
        localStorage.setItem(SAVE_KEY, JSON.stringify(bundle));
        pendingSave.current = false;
        setSaved(Date.now());
        setError("");
      } catch {
        pendingSave.current = true;
        setError(
          "端末に保存できません。空き容量を確認し、セーブ画面からファイルを保管してください。",
        );
      }
    },
    [currentRef, ownerRef, setError, setSaved],
  );
  return { publish, persist };
}
export type LocalPersistence = ReturnType<typeof useLocalPersistence>;

function idleClockChanged(before: State, now: number) {
  if (Math.floor(before.updatedAt / 1000) !== Math.floor(now / 1000)) return true;
  // Keep the original tick precision at the end of a five-second item notice.
  return before.log.some(
    ({ consumable, at }) => consumable && before.updatedAt < at + 5000 && now >= at + 5000,
  );
}

function announceProgress(before: State, after: State, now: number) {
  celebrate(before, after);
  if (document.visibilityState === "visible") {
    const recent = after.squads
      .flatMap((squad) => squad.run?.events || [])
      .filter(
        (event) =>
          event.at > before.updatedAt &&
          now - event.at < 350 &&
          !["assist", "move", "rest"].includes(event.kind),
      );
    soundEvents(recent);
    if (after.clears > before.clears) sound("clear");
  }
}

// The game advances only while it is on screen. `advance` plays the time since the last tick;
// `resume` is for coming back (load, returning to the page, switching or restoring a record)
// and skips the time spent away, so nothing progresses off screen.
export function useLocalAdvance(state: LocalGameState, { publish, persist }: LocalPersistence) {
  const { currentRef, ownerRef, setClock, setError } = state;
  const update = useCallback(
    (now: number, resume: boolean) => {
      const bundle = currentRef.current;
      if (!bundle || !ownerRef.current) return;
      const profile = bundle.profiles.find((item) => item.id === bundle.active);
      if (!profile) {
        setError("選択中の記録を読み込めません。セーブ画面から別の記録を選んでください。");
        return;
      }
      const before = profile.state;
      const idle = !resume && idleClockUpdate(before, now);
      if (idle) {
        profile.state = idle;
        if (idleClockChanged(before, now)) setClock(now);
        return;
      }
      const after = resume ? skipTo(before, now) : settleOnScreen(before, now);
      profile.state = after;
      publish(bundle);
      if (after.clears > before.clears) persist();
      announceProgress(before, after, now);
      setClock(now);
    },
    [currentRef, ownerRef, persist, publish, setClock, setError],
  );
  return {
    advance: useCallback(
      (now: number) => {
        update(now, false);
      },
      [update],
    ),
    resume: useCallback(
      (now: number) => {
        update(now, true);
      },
      [update],
    ),
  };
}
export type LocalAdvance = ReturnType<typeof useLocalAdvance>;

type BackupContext = Pick<
  LocalGameState,
  | "currentRef"
  | "ownerRef"
  | "busyRef"
  | "lastAttemptRef"
  | "mountedRef"
  | "setCloudBusy"
  | "setCloudError"
> &
  LocalPersistence;
async function performBackup(context: BackupContext) {
  if (!context.currentRef.current || !context.ownerRef.current || context.busyRef.current) return;
  context.persist();
  context.busyRef.current = true;
  context.setCloudBusy(true);
  context.lastAttemptRef.current = Date.now();
  try {
    const response = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(context.currentRef.current),
      signal: AbortSignal.timeout(15000),
    });
    const raw: unknown = await response.json(),
      data = parseBackupWriteResponse(raw);
    if (!response.ok) throw Error(data.error || "バックアップを作れませんでした。");
    if (data.at === undefined) throw Error("バックアップの応答を読み取れませんでした。");
    if (context.mountedRef.current) {
      context.currentRef.current.cloudAt = data.at;
      context.publish(context.currentRef.current);
      context.persist();
      context.setCloudError("");
    }
  } catch (error) {
    if (context.mountedRef.current)
      context.setCloudError(errorMessage(error, "バックアップを作れませんでした。"));
  } finally {
    context.busyRef.current = false;
    if (context.mountedRef.current) context.setCloudBusy(false);
  }
}
export function useBackup(state: LocalGameState, persistence: LocalPersistence) {
  const { currentRef, ownerRef, busyRef, lastAttemptRef, mountedRef, setCloudBusy, setCloudError } =
      state,
    { persist, publish } = persistence;
  return useCallback(
    () =>
      performBackup({
        currentRef,
        ownerRef,
        busyRef,
        lastAttemptRef,
        mountedRef,
        setCloudBusy,
        setCloudError,
        persist,
        publish,
      }),
    [
      busyRef,
      currentRef,
      lastAttemptRef,
      mountedRef,
      ownerRef,
      persist,
      publish,
      setCloudBusy,
      setCloudError,
    ],
  );
}

export function useRefreshCopies(state: LocalGameState) {
  const { mountedRef, setCopies, setCloudError } = state;
  return useCallback(async () => {
    try {
      const response = await fetch("/api/backup", {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error("クラウドに接続できません。端末の記録でそのまま遊べます。");
      const raw: unknown = await response.json(),
        data = parseBackupReadResponse(raw);
      if (!mountedRef.current) return;
      setCopies(readableCloudCopies(data));
      setCloudError("");
    } catch (error) {
      if (mountedRef.current)
        setCloudError(
          errorMessage(error, "クラウドに接続できません。端末の記録でそのまま遊べます。"),
        );
    }
  }, [mountedRef, setCloudError, setCopies]);
}
