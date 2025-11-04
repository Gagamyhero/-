/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {FFmpeg} from '@ffmpeg/ffmpeg';
import {fetchFile, toBlobURL} from '@ffmpeg/util';
import {useEffect, useRef, useState} from 'react';

const CORE_VERSION = '0.12.6';
const BASE_URL = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`;

export const useFFmpeg = () => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const ffmpegRef = useRef(new FFmpeg());

  useEffect(() => {
    const loadFFmpeg = async () => {
      const ffmpeg = ffmpegRef.current;
      ffmpeg.on('log', ({message}) => {
        // You can comment this out to reduce console noise
        // console.log(message);
      });

      try {
        console.log('Loading ffmpeg-core.js');
        await ffmpeg.load({
          coreURL: await toBlobURL(
            `${BASE_URL}/ffmpeg-core.js`,
            'text/javascript',
          ),
          wasmURL: await toBlobURL(
            `${BASE_URL}/ffmpeg-core.wasm`,
            'application/wasm',
          ),
        });
        console.log('FFmpeg loaded successfully.');
        setIsLoaded(true);
      } catch (error) {
        console.error('Failed to load FFmpeg:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadFFmpeg();
  }, []);

  const combineVideos = async (videoUrls: string[]): Promise<string> => {
    const ffmpeg = ffmpegRef.current;
    if (!isLoaded) {
      throw new Error('FFmpeg is not loaded yet.');
    }

    // Write files to FFmpeg's virtual file system
    const fileListContent: string[] = [];
    for (let i = 0; i < videoUrls.length; i++) {
      const fileName = `input${i}.mp4`;
      const data = await fetchFile(videoUrls[i]);
      await ffmpeg.writeFile(fileName, data);
      fileListContent.push(`file '${fileName}'`);
    }

    await ffmpeg.writeFile('filelist.txt', fileListContent.join('\n'));

    // Run FFmpeg command to combine videos without re-encoding
    // The concat demuxer is much faster than the concat filter
    await ffmpeg.exec([
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      'filelist.txt',
      '-c',
      'copy',
      'output.mp4',
    ]);

    // Read the result
    const data = (await ffmpeg.readFile('output.mp4')) as Uint8Array;

    // Convert to base64
    const base64 = btoa(
      data.reduce((res, byte) => res + String.fromCharCode(byte), ''),
    );

    // Clean up virtual file system
    for (let i = 0; i < videoUrls.length; i++) {
      await ffmpeg.deleteFile(`input${i}.mp4`);
    }
    await ffmpeg.deleteFile('filelist.txt');
    await ffmpeg.deleteFile('output.mp4');

    return base64;
  };

  return {isLoaded, isLoading, combineVideos};
};
