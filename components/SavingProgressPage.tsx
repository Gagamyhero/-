/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React from 'react';

interface SavingProgressPageProps {
  progress?: {current: number; total: number} | null;
  title?: string;
  subtitle?: string;
}
/**
 * A fullscreen overlay that displays a loading animation and text indicating that
 * a video remix is being created.
 */
export const SavingProgressPage: React.FC<SavingProgressPageProps> = ({
  progress,
  title,
  subtitle,
}) => {
  return (
    <div
      className="fixed inset-0 bg-gray-900 flex flex-col items-center justify-center z-50 animate-fade-in"
      aria-live="polite"
      aria-busy="true">
      <div className="w-16 h-16 border-4 border-dashed rounded-full animate-spin border-purple-500"></div>
      <h2 className="text-2xl font-bold text-white mt-8">
        {progress
          ? `กำลังสร้างฉากที่ ${progress.current} จาก ${progress.total}...`
          : title || 'กำลังสร้างวิดีโอของคุณ...'}
      </h2>
      <p className="text-gray-400 mt-2">
        {subtitle || 'โปรดรอสักครู่ขณะที่เรากำลังสร้างสรรค์ผลงานของคุณ'}
      </p>
    </div>
  );
};