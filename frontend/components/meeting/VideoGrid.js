"use client";

import { VideoTile } from "./VideoTile";

export function VideoGrid({
  participants,
  screenShare = null, // { participant, stream } | null
  layoutMode = "gallery",
  pinnedParticipantId = null,
  stopIncomingVideo = false,
  selectedSpeakerId = "",
  participantReactions = {},
  onTogglePin,
  onAutoplayBlocked,
}) {
  if (screenShare?.stream) {
    return (
      <div className="flex h-full w-full flex-col gap-2 bg-[#1A1A1A] p-2 lg:flex-row">
        <div className="min-h-0 flex-1">
          <VideoTile
            participant={{ ...screenShare.participant, stream: screenShare.stream }}
            isScreenShare
            selectedSpeakerId={selectedSpeakerId}
            onAutoplayBlocked={onAutoplayBlocked}
          />
        </div>
        <div className="flex h-[126px] shrink-0 gap-2 overflow-x-auto lg:h-full lg:w-[216px] lg:flex-col lg:overflow-y-auto">
          {participants.map((p) => (
            <div key={p.id} className="aspect-video h-full shrink-0 lg:h-auto lg:w-full">
              <VideoTile
                participant={p}
                hideVideoInTile={Boolean(!p.isLocal && p.screenSharing)}
                stopIncomingVideo={stopIncomingVideo}
                selectedSpeakerId={selectedSpeakerId}
                activeReaction={participantReactions[p.id]}
                isPinned={pinnedParticipantId === p.id}
                canPin={participants.length > 1}
                onTogglePin={onTogglePin}
                onAutoplayBlocked={onAutoplayBlocked}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const count = participants.length;
  const pinnedTarget =
    pinnedParticipantId !== null
      ? participants.find((p) => p.id === pinnedParticipantId)
      : null;

  // Single participant occupies the entire #1A1A1A canvas cleanly (Screenshot 1)
  if (count === 1) {
    const solo = participants[0];
    return (
      <div className="h-full w-full bg-[#1A1A1A]">
        <VideoTile
          participant={solo}
          isSoloCanvas
          stopIncomingVideo={stopIncomingVideo}
          selectedSpeakerId={selectedSpeakerId}
          activeReaction={participantReactions[solo.id]}
          onAutoplayBlocked={onAutoplayBlocked}
        />
      </div>
    );
  }

  // Speaker view or Pinned participant view when multiple participants exist
  if ((layoutMode === "speaker" || pinnedTarget) && count > 1) {
    const primary =
      pinnedTarget ||
      participants.find((p) => p.isSpeaking && p.audioOn) ||
      participants.find((p) => !p.isLocal) ||
      participants[0];
    const others = participants.filter((p) => p.id !== primary.id);
    return (
      <div className="flex h-full w-full flex-col gap-2 bg-[#1A1A1A] p-2">
        <div className="flex h-[108px] shrink-0 justify-center gap-2 overflow-x-auto">
          {others.map((p) => (
            <div key={p.id} className="aspect-video h-full shrink-0">
              <VideoTile
                participant={p}
                stopIncomingVideo={stopIncomingVideo}
                selectedSpeakerId={selectedSpeakerId}
                activeReaction={participantReactions[p.id]}
                isPinned={pinnedParticipantId === p.id}
                canPin
                onTogglePin={onTogglePin}
                onAutoplayBlocked={onAutoplayBlocked}
              />
            </div>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          <VideoTile
            participant={primary}
            stopIncomingVideo={stopIncomingVideo}
            selectedSpeakerId={selectedSpeakerId}
            activeReaction={participantReactions[primary.id]}
            isPinned={pinnedParticipantId === primary.id}
            canPin
            onTogglePin={onTogglePin}
            onAutoplayBlocked={onAutoplayBlocked}
          />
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
    <div className={`grid h-full w-full gap-2 bg-[#1A1A1A] p-2 ${gridClass}`}>
      {participants.map((p) => (
        <div key={p.id} className="min-h-0 min-w-0">
          <VideoTile
            participant={p}
            stopIncomingVideo={stopIncomingVideo}
            selectedSpeakerId={selectedSpeakerId}
            activeReaction={participantReactions[p.id]}
            isPinned={pinnedParticipantId === p.id}
            canPin={count > 1}
            onTogglePin={onTogglePin}
            onAutoplayBlocked={onAutoplayBlocked}
          />
        </div>
      ))}
    </div>
  );
}
