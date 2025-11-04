/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useState} from 'react';
import {Video} from '../types';
import {useFFmpeg} from '../hooks/useFFmpeg';
import {
  ChevronDownIcon,
  ChevronUpIcon,
  FilmIcon,
  XMarkIcon,
} from './icons';
import {SavingProgressPage} from './SavingProgressPage';
import {getVideoDuration} from './utils';

interface MontagePageProps {
  videos: Video[];
  onSave: (newVideo: Video) => void;
  onCancel: () => void;
  onSetError: (error: string[]) => void;
}

/**
 * A page for reordering and combining multiple video clips into a single montage.
 */
export const MontagePage: React.FC<MontagePageProps> = ({
  videos,
  onSave,
  onCancel,
  onSetError,
}) => {
  const [orderedVideos, setOrderedVideos] = useState<Video[]>(videos);
  const [isCombining, setIsCombining] = useState(false);
  const {isLoaded, isLoading: isFFmpegLoading, combineVideos} = useFFmpeg();

  const moveVideo = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= orderedVideos.length) return;
    const newOrderedVideos = [...orderedVideos];
    [newOrderedVideos[index], newOrderedVideos[newIndex]] = [
      newOrderedVideos[newIndex],
      newOrderedVideos[index],
    ];
    setOrderedVideos(newOrderedVideos);
  };

  const handleCombine = async () => {
    if (!isLoaded || isCombining) return;
    setIsCombining(true);
    try {
      const videoUrls = orderedVideos.map((v) => v.videoUrl);
      const combinedVideoBase64 = await combineVideos(videoUrls);
      const mimeType = 'video/mp4';
      const src = `data:${mimeType};base64,${combinedVideoBase64}`;

      const firstVideoTitle =
        orderedVideos[0]?.title.substring(0, 20) || 'วิดีโอรวม';
      const newVideo: Video = {
        id: self.crypto.randomUUID(),
        title: `วิดีโอรวม: "${firstVideoTitle}..."`,
        description: `วิดีโอรวมของคลิป ${orderedVideos.length} คลิป`,
        videoUrl: src,
        duration: await getVideoDuration(src),
        aspectRatio: orderedVideos[0]?.aspectRatio || '16:9',
        createdAt: Date.now(),
      };
      onSave(newVideo);
    } catch (error) {
      console.error('Failed to combine videos:', error);
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      onSetError([
        'การรวมวิดีโอล้มเหลว',
        'เกิดข้อผิดพลาดขณะประมวลผลวิดีโอของคุณ',
        `รายละเอียด: ${errorMessage}`,
      ]);
      onCancel(); // Go back to the main page
    } finally {
      setIsCombining(false);
    }
  };

  if (isFFmpegLoading) {
    return (
      <SavingProgressPage
        title="กำลังโหลดเครื่องมือแก้ไข..."
        subtitle="นี่เป็นเพียงครั้งแรกเท่านั้น"
      />
    );
  }

  if (isCombining) {
    return (
      <SavingProgressPage
        title="กำลังรวมวิดีโอ..."
        subtitle="อาจใช้เวลาสักครู่ ขึ้นอยู่กับจำนวนคลิป"
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans flex flex-col items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-3xl bg-gray-800/60 backdrop-blur-lg border border-white/10 p-6 md:p-8 rounded-lg shadow-2xl relative">
        <header className="mb-6 text-center">
          <h1 className="text-2xl md:text-3xl font-bold text-white mb-1">
            รวมวิดีโอของคุณ
          </h1>
          <p className="text-gray-400">
            จัดลำดับคลิปของคุณใหม่ แล้วสร้างวิดีโอรวมของคุณ
          </p>
        </header>

        <button
          onClick={onCancel}
          className="absolute top-3 right-3 text-gray-400 hover:text-white z-10 p-2 rounded-full bg-transparent hover:bg-gray-700 transition-colors"
          aria-label="ยกเลิกการรวมวิดีโอ">
          <XMarkIcon className="w-6 h-6" />
        </button>

        <main className="max-h-[60vh] overflow-y-auto pr-2">
          <ul className="space-y-3">
            {orderedVideos.map((video, index) => (
              <li
                key={video.id}
                className="flex items-center gap-4 bg-gray-900/50 p-3 rounded-lg">
                <span className="text-xl font-mono text-gray-500">
                  {index + 1}
                </span>
                <video
                  src={video.videoUrl}
                  className="w-24 h-14 object-cover rounded-md bg-black"
                  muted
                  preload="metadata"
                />
                <div className="flex-grow min-w-0">
                  <p className="font-semibold text-gray-200 truncate">
                    {video.title}
                  </p>
                  <p className="text-sm text-gray-400 truncate">
                    {video.description}
                  </p>
                </div>
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => moveVideo(index, 'up')}
                    disabled={index === 0}
                    className="p-1.5 rounded-md bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    aria-label={`ย้าย "${video.title}" ขึ้น`}>
                    <ChevronUpIcon className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => moveVideo(index, 'down')}
                    disabled={index === orderedVideos.length - 1}
                    className="p-1.5 rounded-md bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    aria-label={`ย้าย "${video.title}" ลง`}>
                    <ChevronDownIcon className="w-5 h-5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </main>

        <footer className="flex justify-end gap-4 mt-8">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-lg bg-gray-600 hover:bg-gray-700 text-white font-semibold transition-colors">
            ยกเลิก
          </button>
          <button
            onClick={handleCombine}
            disabled={!isLoaded || orderedVideos.length < 2 || isCombining}
            className="flex items-center gap-2 px-6 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed">
            <FilmIcon className="w-5 h-5" />
            <span>รวม {orderedVideos.length} วิดีโอ</span>
          </button>
        </footer>
      </div>
    </div>
  );
};