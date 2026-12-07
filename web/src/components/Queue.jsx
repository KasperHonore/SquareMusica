import { useState } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { QueueItem } from './QueueItem';
import { QueueHeader } from './QueueHeader';
import { EmptyQueue } from './EmptyQueue';

/**
 * Unique ids for the tracks (handles unresolved Spotify tracks). The same song
 * can be queued twice, so later copies get #2, #3, ... (React and dnd-kit
 * need unique ids, or rows get duplicated or lost).
 */
function getTrackIds(tracks) {
  const seen = new Map();
  return tracks.map((track, index) => {
    const base =
      track.url ||
      (track.spotifyData?.spotifyId
        ? `spotify:${track.spotifyData.spotifyId}`
        : `track:${index}:${track.title}`);
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}#${count}`;
  });
}

export function Queue({
  tracks,
  onReorder,
  onRemove,
  onShuffle,
  onClear,
  resolutionStats,
  isRightPanel = false
}) {
  const [activeId, setActiveId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const trackIds = getTrackIds(tracks);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  );

  const handleDragStart = (event) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    setActiveId(null);

    if (active.id !== over?.id) {
      const oldIndex = trackIds.indexOf(active.id);
      const newIndex = trackIds.indexOf(over.id);
      onReorder(oldIndex, newIndex);
    }
  };

  const handleDragCancel = () => {
    setActiveId(null);
  };

  const handleRemove = (index, trackId) => {
    setRemovingId(trackId);
    setTimeout(() => {
      onRemove(index);
      setRemovingId(null);
    }, 250);
  };

  const hasUnresolved =
    resolutionStats &&
    (resolutionStats.unresolved > 0 ||
      resolutionStats.resolving > 0 ||
      resolutionStats.pending > 0);

  const activeIndex = activeId ? trackIds.indexOf(activeId) : -1;
  const activeTrack = activeIndex >= 0 ? tracks[activeIndex] : null;

  const isEmpty = tracks.length === 0;

  return (
    <div
      className="h-full flex-1 min-h-0 flex flex-col"
      role="region"
      aria-labelledby="queue-heading"
    >
      <QueueHeader
        count={tracks.length}
        isEmpty={isEmpty}
        hasUnresolved={hasUnresolved}
        isRightPanel={isRightPanel}
        onShuffle={onShuffle}
        onClear={onClear}
      />

      <style>{`
        .wave-queue-action:hover:not(:disabled) { color: var(--color-accent) !important; }
        .wave-queue-action-danger:hover:not(:disabled) { color: var(--color-danger) !important; }
      `}</style>

      {/* Queue list */}
      {isEmpty ? (
        <EmptyQueue isRightPanel={isRightPanel} />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <SortableContext items={trackIds} strategy={verticalListSortingStrategy}>
            <div
              className="flex-1 min-h-0 overflow-y-auto queue-list"
              style={{
                padding: isRightPanel ? '0 10px 12px' : '0 0 12px',
                scrollbarGutter: 'stable'
              }}
              role="list"
              aria-label="Queue items"
            >
              {tracks.map((track, index) => {
                const trackId = trackIds[index];
                return (
                  <QueueItem
                    key={trackId}
                    track={track}
                    index={index}
                    trackId={trackId}
                    onRemove={handleRemove}
                    isUpNext={index === 0}
                    isRemoving={removingId === trackId}
                    isDraggingActive={activeId !== null}
                    isBeingDragged={activeId === trackId}
                    isRightPanel={isRightPanel}
                  />
                );
              })}
            </div>
          </SortableContext>

          <DragOverlay
            dropAnimation={{
              duration: 200,
              easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)'
            }}
          >
            {activeTrack ? (
              <QueueItem
                track={activeTrack}
                index={activeIndex}
                trackId={activeId}
                onRemove={() => {}}
                isUpNext={activeIndex === 0}
                isOverlay
                isRightPanel={isRightPanel}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
    </div>
  );
}
