

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';
import {ArrowDownTrayIcon} from './icons';
import {GeneratedImage} from '../types';

interface ImageCardProps {
  image: GeneratedImage;
}

export const ImageCard: React.FC<ImageCardProps> = ({image}) => {
  const handleDownload = async () => {
    try {
      const res = await fetch(image.imageUrl);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const safePrompt = image.prompt
        .substring(0, 50)
        .trim()
        .replace(/[^\w\u0E00-\u0E7F]/g, '_')
        .replace(/__+/g, '_')
        .toLowerCase();
      link.download = `${safePrompt || 'รูปภาพ-soluntra'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      console.error('Download failed:', error);
    }
  };

  return (
    <div className="group relative w-full text-left bg-gray-800/60 backdrop-blur-lg border border-white/10 rounded-lg overflow-hidden shadow-lg transform transition-all duration-300 hover:-translate-y-2 hover:shadow-purple-500/30">
      <img
        src={image.imageUrl}
        alt={image.prompt}
        className="w-full object-cover pointer-events-none aspect-square"
      />
      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
        <p className="text-white text-sm line-clamp-3 mb-4">{image.prompt}</p>
        <div className="flex justify-end">
          <button
            onClick={handleDownload}
            className="p-2 rounded-full bg-black/40 hover:bg-black/60 text-white hover:text-purple-300 transition-colors"
            aria-label={`ดาวน์โหลดรูปภาพ: ${image.prompt}`}
            title="ดาวน์โหลดรูปภาพ">
            <ArrowDownTrayIcon className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
