/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

/**
 * Formats a duration in seconds into a M:SS string.
 * @param seconds The duration in seconds.
 * @returns The formatted time string (e.g., "1:05") or null if input is invalid.
 */
export const formatDuration = (seconds: number | undefined): string | null => {
  if (seconds === undefined || isNaN(seconds) || seconds < 0) {
    return null;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
};

/**
 * Asynchronously gets the duration of a video from its source URL.
 * @param videoSrc The source URL of the video (can be a blob, data URL, or remote URL).
 * @returns A promise that resolves with the duration of the video in seconds.
 */
export function getVideoDuration(videoSrc: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      resolve(video.duration);
    };
    video.onerror = (e) => {
      console.error('Error loading video metadata:', e);
      reject(new Error('Could not get video duration.'));
    };
    video.src = videoSrc;
  });
}
