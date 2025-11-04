

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Video} from '../types';
import {
  ArrowDownTrayIcon,
  PencilSquareIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  XMarkIcon,
} from './icons';
import {formatDuration} from './utils';

interface VideoPlayerProps {
  video: Video;
  onClose: () => void;
  onEdit: (video: Video) => void;
}

/**
 * A component that renders a video player with controls, description, and edit button.
 */
export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  video,
  onClose,
  onEdit,
}) => {
  const durationString = formatDuration(video.duration);
  const [isNarrating, setIsNarrating] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleDownload = async () => {
    try {
      let blob: Blob;

      if (video.videoUrl.startsWith('data:')) {
        const res = await fetch(video.videoUrl);
        blob = await res.blob();
      } else {
        const res = await fetch(video.videoUrl);
        if (!res.ok) {
          throw new Error(`Failed to fetch video: ${res.statusText}`);
        }
        blob = await res.blob();
      }

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const safePrompt = video.description
        .substring(0, 50)
        .trim()
        .replace(/[^\w\u0E00-\u0E7F]/g, '_')
        .replace(/__+/g, '_')
        .toLowerCase();
      link.download = `${safePrompt || 'วิดีโอ-soluntra'}.mp4`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  const handleToggleNarration = useCallback(() => {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setIsNarrating(false);
    } else {
      const utterance = new SpeechSynthesisUtterance(video.description);
      const voices = window.speechSynthesis.getVoices();
      const thaiVoice = voices.find((voice) => voice.lang.startsWith('th'));
      if (thaiVoice) {
        utterance.voice = thaiVoice;
      }
      utterance.onend = () => setIsNarrating(false);
      utterance.onerror = () => {
        console.error('Speech synthesis error');
        setIsNarrating(false);
      };
      window.speechSynthesis.speak(utterance);
      setIsNarrating(true);
    }
  }, [video.description]);

  // Effect to cancel speech on unmount or video change
  useEffect(() => {
    return () => {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, [video.id]);

  // Effect for auto-narration
  useEffect(() => {
    const videoElement = videoRef.current;
    if (video.narrationEnabled && videoElement) {
      const startNarrationOnPlay = () => {
        if (!window.speechSynthesis.speaking) {
          handleToggleNarration();
        }
      };
      videoElement.addEventListener('play', startNarrationOnPlay);
      return () => {
        videoElement.removeEventListener('play', startNarrationOnPlay);
      };
    }
  }, [video.id, video.narrationEnabled, handleToggleNarration]);

  return (
    <div
      className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center animate-fade-in"
      onClick={onClose}
      aria-modal="true"
      role="dialog">
      <div
        className="bg-gray-800/60 backdrop-blur-lg border border-white/10 rounded-lg shadow-2xl w-full max-w-4xl relative overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex-shrink-0 p-2 sm:p-4">
          <button
            onClick={onClose}
            className="absolute top-2 right-2 text-white/70 hover:text-white z-10 p-2 rounded-full bg-black/20 hover:bg-black/40 transition-colors"
            aria-label="ปิดโปรแกรมเล่นวิดีโอ">
            <XMarkIcon className="w-6 h-6 sm:w-8 sm:h-8" />
          </button>
          <div className="aspect-w-16 aspect-h-9 bg-black rounded-md overflow-hidden">
            <video
              ref={videoRef}
              key={video.id}
              className="w-full h-full"
              src={video.videoUrl}
              controls
              autoPlay
              loop
              aria-label={video.title}
            />
          </div>
        </div>
        <div className="flex-1 p-4 pt-2 overflow-y-auto">
          <div className="flex justify-between items-start gap-4">
            <p className="text-sm text-gray-400 mt-0 whitespace-pre-wrap flex-1">
              {video.description}
            </p>
            <div className="flex-shrink-0 flex items-center gap-3">
              {durationString && (
                <span
                  className="text-sm text-gray-400 font-mono"
                  aria-label={`ความยาววิดีโอ: ${durationString}`}>
                  {durationString}
                </span>
              )}
              <button
                onClick={handleToggleNarration}
                className="flex items-center gap-2 bg-gray-600 hover:bg-gray-500 text-white font-bold py-2 px-3 rounded-lg transition-colors text-sm"
                aria-label={
                  isNarrating ? 'หยุดการบรรยาย' : 'เริ่มการบรรยาย'
                }>
                {isNarrating ? (
                  <SpeakerXMarkIcon className="w-5 h-5" />
                ) : (
                  <SpeakerWaveIcon className="w-5 h-5" />
                )}
                <span className="hidden sm:inline">
                  {isNarrating ? 'หยุด' : 'บรรยาย'}
                </span>
              </button>
              <button
                onClick={handleDownload}
                className="flex items-center gap-2 bg-gray-600 hover:bg-gray-500 text-white font-bold py-2 px-3 rounded-lg transition-colors text-sm"
                aria-label="ดาวน์โหลดวิดีโอ">
                <ArrowDownTrayIcon className="w-5 h-5" />
                <span className="hidden sm:inline">ดาวน์โหลด</span>
              </button>
              <button
                onClick={() => onEdit(video)}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-3 rounded-lg transition-colors text-sm"
                aria-label="แก้ไขรายละเอียดวิดีโอ">
                <PencilSquareIcon className="w-5 h-5" />
                <span className="hidden sm:inline">แก้ไข</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};