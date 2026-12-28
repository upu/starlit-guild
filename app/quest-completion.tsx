"use client";
import { JourneyLight } from "./journey-light";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { Story } from "@/lib/stories";
import { StoryReader } from "./story-scenes";
import { useStoryAdvance } from "./use-story-advance";
import { StoryHeading } from "./story-heading";

function clearCard(questName: string, ready: boolean, onClick: () => void) {
  return (
    <button className="quest-clear-card" disabled={!ready} onClick={onClick}>
      <JourneyLight />
      <strong>クエストクリア</strong>
      <span>{questName}</span>
      <small>
        次へ
        <ChevronRight size={18} />
      </small>
    </button>
  );
}

export function QuestCompletion({
  story,
  questName,
  ready,
  onRead,
  onClose,
  completedAdventure,
}: {
  story: Story;
  questName: string;
  ready: boolean;
  onRead: () => boolean;
  onClose: () => void;
  completedAdventure?: string;
}) {
  const [reading, setReading] = useState(story.chapter === "interlude");
  const { readerRef, onPointerDownOutside } = useStoryAdvance();
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        className={"phone-dialog " + (reading ? "story-dialog" : "quest-completion")}
        showCloseButton={false}
        onPointerDownOutside={reading ? onPointerDownOutside : undefined}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
      >
        {reading ? (
          <StoryHeading title={story.title} description={story.place} readerRef={readerRef} />
        ) : (
          <DialogHeader className="sr-only">
            <DialogTitle>クエストクリア</DialogTitle>
            <DialogDescription>{questName}</DialogDescription>
          </DialogHeader>
        )}
        {reading ? (
          <StoryReader
            story={story}
            ready={ready}
            onRead={onRead}
            onClose={onClose}
            advanceRef={readerRef}
            completedAdventure={completedAdventure}
          />
        ) : (
          clearCard(questName, ready, () => {
            setReading(true);
          })
        )}
      </DialogContent>
    </Dialog>
  );
}
