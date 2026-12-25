"use client";
import { useRef, useState } from "react";
import Image from "next/image";
import { questScenery } from "@/lib/scenery";
import { storyParty } from "@/lib/story-party";
import { Check, ChevronDown, MapPin, Users } from "lucide-react";
import { availableQuests, heroes, type State, type Quest } from "@/lib/game";
import { storyStages, nextStage, TRADE_QUEST } from "@/lib/prologue";
import { questChapters, questChapter } from "@/lib/quest-navigation";
import { QuestProgressionSetting } from "./quest-progression-setting";

type Props = {
  state: State;
  selected: string;
  onSelect: (id: string) => void;
  onConfirm: (id: string) => void;
  ready: boolean;
  onAutoNextChange: (value: boolean) => void;
};

// Only chapters with an unlocked quest are listed; locked chapters stay hidden.
function openChapters(unlocked: Quest[]) {
  return questChapters.filter((item) => unlocked.some((q) => questChapter(q.id) === item.id));
}

function ChapterSelector({
  chapter,
  chapters,
  ready,
  onChange,
}: {
  chapter: ReturnType<typeof questChapter>;
  chapters: ReturnType<typeof openChapters>;
  ready: boolean;
  onChange: (id: ReturnType<typeof questChapter>) => void;
}) {
  return (
    <div className="quest-chapters">
      <span className="quest-chapter-field">
        <select
          aria-label="クエストの章"
          value={chapter}
          disabled={!ready}
          onChange={(event) => {
            const item = chapters.find((item) => item.id === event.currentTarget.value);
            if (item) onChange(item.id);
          }}
        >
          {chapters.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </div>
  );
}

function questOption(
  item: Quest,
  selected: string,
  next: string,
  done: State["done"],
  ready: boolean,
  onSelect: Props["onSelect"],
  onConfirm: Props["onConfirm"],
) {
  return (
    <button
      type="button"
      className="quest-option"
      key={item.id}
      disabled={!ready}
      aria-pressed={selected === item.id}
      onClick={() => {
        if (!ready) return;
        if (selected === item.id) onConfirm(item.id);
        else onSelect(item.id);
      }}
    >
      <Image
        className="quest-option-art"
        src={questScenery(item, "thumbnail")}
        alt=""
        width={320}
        height={320}
        loading="lazy"
        unoptimized
      />
      <span className="quest-option-copy">
        <span className="quest-option-meta">
          <small>
            {storyStages.find((stage) => stage.quest === item.id)?.number || item.region}
          </small>
          {done[item.id] > 0 ? (
            <span
              className="quest-clear-badge"
              role="img"
              aria-label="クリア済み"
              title="クリア済み"
            >
              <Check size={12} aria-hidden="true" />
            </span>
          ) : (
            item.id === next && <small className="quest-progress">次のステージ</small>
          )}
          {item.availability === "once" && <small>一度きり</small>}
        </span>
        <b>{item.name}</b>
      </span>
      {selected === item.id && (
        <span className="quest-bookmark" aria-hidden="true">
          ✦
        </span>
      )}
    </button>
  );
}

function chapterCandidate(quests: Quest[], selected: string, next: string) {
  return (
    quests.find((item) => item.id === selected) ??
    quests.find((item) => item.id === next) ??
    quests[0]
  );
}
export function QuestPicker({
  state: s,
  selected,
  onSelect,
  onConfirm,
  ready,
  onAutoNextChange,
}: Props) {
  const unlocked = availableQuests(s),
    q = unlocked.find((q) => q.id === selected) || unlocked[0];
  const chapters = openChapters(unlocked);
  const [chapter, setChapter] = useState(() => questChapter(q.id));
  const next = nextStage(s).quest;
  function changeChapter(id: typeof chapter) {
    const quests = unlocked.filter((item) => questChapter(item.id) === id);
    if (!ready || !quests.length) return;
    setChapter(id);
    onSelect(chapterCandidate(quests, selected, next).id);
  }
  const setting = (
    <QuestProgressionSetting
      checked={s.autoNextQuest === true}
      onChange={onAutoNextChange}
      disabled={!ready}
      compact
    />
  );
  if (unlocked.length === 1 && q.id === TRADE_QUEST && !s.done[q.id])
    return (
      <div className="quest-picker quest-intro">
        <FirstQuest quest={q} ready={ready} onConfirm={onConfirm} />
        {setting}
      </div>
    );
  return (
    <div className="quest-picker">
      {chapters.length > 1 && (
        <ChapterSelector
          chapter={chapter}
          chapters={chapters}
          ready={ready}
          onChange={changeChapter}
        />
      )}
      <div className="quest-list-scroll">
        <p className="departure-party">
          <span>{partyNames(q)}</span>
        </p>
        <div className="quest-options" aria-label="クエストの一覧">
          {unlocked
            .filter((item) => questChapter(item.id) === chapter)
            .map((item) => questOption(item, q.id, next, s.done, ready, onSelect, onConfirm))}
        </div>
      </div>
      <QuestSummary quest={q} ready={ready} onConfirm={onConfirm} />
      {setting}
    </div>
  );
}

function partyNames(q: Quest) {
  return storyParty(q.id)
    .map((id) => heroes.find((h) => h.id === id)?.name ?? "不明な仲間")
    .join("・");
}

type DestinationProps = Pick<Props, "ready" | "onConfirm"> & { quest: Quest };

function FirstQuest({ quest: q, ready, onConfirm }: DestinationProps) {
  const button = useDestinationButton(q, ready, onConfirm);
  const chapter = questChapters.find((item) => item.id === questChapter(q.id));
  const stage = storyStages.find((item) => item.quest === q.id);
  return (
    <>
      <section className="quest-brief">
        <div className="quest-brief-art">
          <Image
            src={questScenery(q, "thumbnail")}
            alt=""
            width={320}
            height={320}
            unoptimized
            loading="eager"
          />
          <span>
            {chapter?.label}　{stage?.number}
          </span>
          <h3>{q.name}</h3>
        </div>
        <p>{q.desc}</p>
        <div className="quest-companions">
          <Users size={16} aria-hidden="true" />
          同行者<strong>{partyNames(q)}</strong>
        </div>
      </section>
      <button type="button" className="quest-confirm" {...button}>
        <MapPin size={18} aria-hidden="true" />
        この行き先に決める
      </button>
      <p className="quest-next-step">決めたら、冒険画面で「出発」を押そう。</p>
    </>
  );
}

function QuestSummary({ quest: q, ready, onConfirm }: DestinationProps) {
  const button = useDestinationButton(q, ready, onConfirm);
  return (
    <button
      type="button"
      className="quest-summary"
      aria-label={`${q.name}を行先に決定`}
      {...button}
    >
      <span className="quest-summary-label">
        選択中 · {storyStages.find((stage) => stage.quest === q.id)?.number || q.region}
      </span>
      <span className="quest-summary-title">{q.name}</span>
      <span className="quest-description">{q.desc}</span>
    </button>
  );
}

function useDestinationButton(
  q: Quest,
  ready: boolean,
  onConfirm: Props["onConfirm"],
): React.ButtonHTMLAttributes<HTMLButtonElement> {
  const pointer = useRef({ x: 0, y: 0, moved: false });
  return {
    disabled: !ready,
    onPointerDown(event) {
      pointer.current = { x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove(event) {
      if (Math.hypot(event.clientX - pointer.current.x, event.clientY - pointer.current.y) > 10)
        pointer.current.moved = true;
    },
    onPointerCancel() {
      pointer.current.moved = true;
    },
    onClick(event) {
      if (
        !ready ||
        (event.detail > 0 && pointer.current.moved) ||
        window.getSelection()?.toString()
      )
        return;
      onConfirm(q.id);
    },
  };
}
