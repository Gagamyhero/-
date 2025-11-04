/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import {Video} from '../types';
import {CheckCircleIcon, PlayIcon} from './icons';
import {formatDuration} from './utils';

interface VideoCardProps {
  video: Video;
  onPlay: (video: Video) => void;
  onSelect: (video: Video) => void;
  isSelected: boolean;
}

/**
 * A component that renders a video card with a thumbnail, title, and play button.
 */
export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  onPlay,
  onSelect,
  isSelected,
}) => {
  const durationString = formatDuration(video.duration);
  return (
    <div
      className={`group w-full text-left bg-gray-800/60 backdrop-blur-lg border border-white/10 rounded-lg overflow-hidden shadow-lg transform transition-all duration-300 ${
        isSelected
          ? 'ring-2 ring-purple-500 -translate-y-2 shadow-purple-500/30'
          : 'hover:-translate-y-2 hover:shadow-gray-500/30'
      }`}>
      <div className="relative">
        <button
          type="button"
          onClick={() => onSelect(video)}
          className="absolute inset-0 z-10 cursor-pointer"
          aria-label={`เลือกวิดีโอ: ${video.title}`}></button>
        <video
          className="w-full h-48 object-cover pointer-events-none"
          src={video.videoUrl}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"></video>
        {durationString && (
          <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded font-mono z-20">
            {durationString}
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(video);
            }}
            className="z-20 p-2 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
            aria-label={`เล่นวิดีโอ: ${video.title}`}>
            <PlayIcon className="w-16 h-16 text-white opacity-80 drop-shadow-lg group-hover:opacity-100 transform group-hover:scale-110 transition-transform" />
          </button>
        </div>
        {isSelected && (
          <div
            className="absolute top-2 right-2 z-20"
            aria-label="วิดีโอที่เลือก">
            <CheckCircleIcon className="w-8 h-8 text-purple-500 bg-gray-900/50 rounded-full" />
          </div>
        )}
      </div>
      <div className="p-4">
        <h3
          className="text-base font-semibold text-gray-200 truncate"
          title={video.title}>
          {video.title}
        </h3>
      </div>
    </div>
  );
};