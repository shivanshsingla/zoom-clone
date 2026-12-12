"use client";

import { VideoTile } from "./VideoTile";

export function VideoGrid({
  participants,
  screenShare = null, // { participant, stream } | null
  layoutMode = "gallery",
  onAutoplayBlocked,
}) {
  if (screenShare?.stream) {
    return (
      <div className="flex h-full w-full flex-col gap-2.5 lg:flex-row">
        <div className="min-h-0 flex-1">
          <VideoTile
            participant={{ ...screenShare.participant, stream: screenShare.stream }}
            isScreenShare
            onAutoplayBlocked={onAutoplayBlocked}
          />
        </div>
        <div className="flex h-[130px] shrink-0 gap-2 overflow-x-auto lg:h-full lg:w-[220px] lg:flex-col lg:overflow-y-auto">
          {participants.map((p) => (
            <div key={p.id} className="aspect-video h-full shrink-0 lg:h-auto lg:w-full">
              <VideoTile participant={p} onAutoplayBlocked={onAutoplayBlocked} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const count = participants.length;

  // Speaker view when multiple participants exist
  if (layoutMode === "speaker" && count > 1) {
    const speaker =
      participants.find((p) => p.isSpeaking && p.audioOn) || participants[0];
    const others = participants.filter((p) => p.id !== speaker.id);
    return (
      <div className="flex h-full w-full flex-col gap-2.5">
        <div className="flex h-[108px] shrink-0 justify-center gap-2 overflow-x-auto">
          {others.map((p) => (
            <div key={p.id} className="aspect-video h-full shrink-0">
              <VideoTile participant={p} onAutoplayBlocked={onAutoplayBlocked} />
            </div>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          <VideoTile participant={speaker} onAutoplayBlocked={onAutoplayBlocked} />
        </div>
      </div>
    );
  }

  // Adaptive gallery grid based on actual connected participant count
  let gridClass = "grid-cols-1 grid-rows-1";
  if (count === 2) {
    gridClass = "grid-cols-1 md:grid-cols-2";
  } else if (count >= 3 && count <= 4) {
    gridClass = "grid-cols-1 sm:grid-cols-2";
  } else if (count >= 5 && count <= 6) {
    gridClass = "grid-cols-2 lg:grid-cols-3";
  } else if (count >= 7) {
    gridClass = "grid-cols-2 sm:grid-cols-3";
  }

  return (
    <div className={`grid h-full w-full gap-2 ${gridClass}`}>
      {participants.map((p) => (
        <div key={p.id} className="min-h-0 min-w-0">
          <VideoTile participant={p} onAutoplayBlocked={onAutoplayBlocked} />
        </div>
      ))}
    </div>
  );
}
