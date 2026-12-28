"use client";
import type { State } from "@/lib/game";
import { prologueStages } from "@/lib/prologue";
import Image from "next/image";
import "./start-screen.css";
import { SceneAtmosphere } from "./scene-atmosphere";
import { APP_VERSION } from "./app-version";
import { DiscordLink } from "./discord-link";

export function StartScreen({
  state,
  ready,
  error,
  onStart,
}: {
  state?: State;
  ready: boolean;
  error: string;
  onStart: () => void;
}) {
  return (
    <main className="start-screen">
      <picture className="start-art">
        <source
          media="(orientation: portrait)"
          srcSet="/title/starlight-towers-portrait.webp"
          width={1024}
          height={1536}
        />
        {/* Keep the native picture fallback so portrait art direction is selected before hydration. */}
        <img
          src="/title/starlight-towers.webp"
          alt="星空の下、リンデの町と丘の塔、遠くの街道に紫の灯りがともる風景"
          width={1536}
          height={1024}
          fetchPriority="high"
        />
      </picture>
      <SceneAtmosphere tone="night" />
      {ready && !error && state && <FirstChapterStars state={state} />}
      <h1 className="start-title">
        <Image
          className="start-logo"
          src="/title/starlit-guild-logo.webp"
          alt="星灯りの旅団 — STARLIT GUILD"
          width={1536}
          height={1024}
          priority
          unoptimized
        />
      </h1>
      <div className="start-entry">
        <button
          type="button"
          disabled={!ready && !error}
          aria-label={error ? "記録を確認する" : ready ? "冒険を始める" : "旅の支度中"}
          onClick={onStart}
        >
          {error ? "記録を確認する" : ready ? "- START -" : "- LOADING -"}
        </button>
        {error && <p role="alert">{error}</p>}
        <DiscordLink />
        <span className="start-version">v{APP_VERSION}</span>
      </div>
    </main>
  );
}

// Three stars lead up to a lantern. Keep the title usable without a second image request.
function FirstChapterStars({ state }: { state: State }) {
  if (
    !prologueStages.every(
      ({ quest }) => state.done[quest] > 0 && state.story?.read.includes(quest + "-return"),
    )
  )
    return null;
  return (
    <svg className="title-constellation" aria-hidden="true" viewBox="0 0 180 86" fill="none">
      <path
        d="M10 67 44 47 72 53 107 33 130 9 162 21 159 53 130 66 107 33 162 21 M130 9 135 40 130 66"
        stroke="#ffdf9b"
        strokeOpacity=".7"
        strokeWidth="1.1"
      />
      {[
        [10, 67, 2],
        [44, 47, 3],
        [72, 53, 2],
        [107, 33, 2],
        [130, 9, 3],
        [162, 21, 2],
        [159, 53, 2],
        [130, 66, 2],
      ].map(([x, y, radius]) => (
        <circle key={x} cx={x} cy={y} r={radius} fill="#fff4c7" />
      ))}
      <path
        fill="#fffbe8"
        stroke="#ffd685"
        d="M135 26 Q136 39 147 40 Q136 41 135 54 Q134 41 123 40 Q134 39 135 26Z"
      />
    </svg>
  );
}
