

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useState} from 'react';
import {Video} from '../types';
import {SparklesIcon, SpeakerWaveIcon, SpeakerXMarkIcon} from './icons';
import {CINEMATIC_STYLES, RATIOS} from '../constants';
import {Option, OptionSelector} from './OptionSelector';
import {ToggleSwitch} from './ToggleSwitch';
import {useTTS} from '../hooks/useTTS';

interface EditVideoPageProps {
  video: Video;
  onSave: (
    updatedVideo: Video,
    aspectRatio: string,
    duration: number,
    style: string,
    narrationEnabled: boolean,
  ) => void;
  onCancel: () => void;
  onImprovePrompt: (prompt: string) => Promise<string>;
}

interface DurationSelectorProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}

const DurationSelector: React.FC<DurationSelectorProps> = ({
  value,
  onChange,
  min = 2,
  max = 16,
}) => {
  return (
    <div className="mt-4">
      <label
        htmlFor="duration-slider"
        className="block text-sm font-medium text-gray-300 mb-2">
        ความยาววิดีโอ: <span className="font-mono">{value} วินาที</span>
      </label>
      <input
        id="duration-slider"
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value, 10))}
        className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
      />
    </div>
  );
};

const ASPECT_RATIO_OPTIONS: ReadonlyArray<Option<string>> = RATIOS.map(
  (ratio) => ({
    value: ratio.value,
    label: (
      <>
        <span className="text-xs font-semibold">{ratio.label}</span>
        <span className="text-xs font-mono mt-1">{ratio.value}</span>
      </>
    ),
  }),
);

const CINEMATIC_STYLE_OPTIONS: ReadonlyArray<Option<string>> =
  CINEMATIC_STYLES.map((style) => ({
    value: style.value,
    label: <span className="text-sm font-semibold">{style.label}</span>,
  }));

/**
 * A page that allows the user to edit the description of a video.
 * It provides input field for the description and buttons to save or cancel the changes.
 */
export const EditVideoPage: React.FC<EditVideoPageProps> = ({
  video,
  onSave,
  onCancel,
  onImprovePrompt,
}) => {
  const [description, setDescription] = useState(video.description);
  const [aspectRatio, setAspectRatio] = useState(video.aspectRatio || '16:9');
  const [duration, setDuration] = useState(
    Math.max(2, Math.min(16, Math.round(video.duration || 8))),
  );
  const [style, setStyle] = useState('none');
  const [narrationEnabled, setNarrationEnabled] = useState(
    video.narrationEnabled ?? false,
  );
  const [isImproving, setIsImproving] = useState(false);
  const {
    isSpeaking: isDescriptionSpeaking,
    isSupported: isTTSSupported,
    speak: speakDescription,
    cancel: cancelDescriptionSpeech,
  } = useTTS();

  const handleSave = () => {
    onSave(
      {...video, description},
      aspectRatio,
      duration,
      style,
      narrationEnabled,
    );
  };

  const handleImprove = async () => {
    if (!description.trim() || isImproving) return;
    setIsImproving(true);
    try {
      const improved = await onImprovePrompt(description);
      setDescription(improved);
    } catch (error) {
      console.error(error);
    } finally {
      setIsImproving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans flex flex-col items-center justify-center p-4 animate-fade-in">
      <div className="w-full max-w-2xl bg-gray-800/60 backdrop-blur-lg border border-white/10 p-6 md:p-8 rounded-lg shadow-2xl">
        <header className="mb-6">
          <h1 className="text-2xl md:text-3xl font-bold text-white mb-1">
            แก้ไขวิดีโอ
          </h1>
        </header>

        <main>
          <div className="mb-6">
            <div className="flex justify-between items-center mb-2">
              <label
                htmlFor="description"
                className="block text-sm font-medium text-gray-300">
                ข้อความสำหรับสร้างวิดีโอ
              </label>
              <button
                onClick={handleImprove}
                disabled={!description.trim() || isImproving}
                className="flex items-center gap-2 px-3 py-1 rounded-md bg-gray-700 hover:bg-gray-600 text-sm text-gray-200 transition-colors disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed">
                {isImproving ? (
                  <div className="w-4 h-4 border-2 border-dashed rounded-full animate-spin border-white"></div>
                ) : (
                  <SparklesIcon className="w-4 h-4" />
                )}
                <span>ปรับปรุง</span>
              </button>
            </div>
            <div className="relative w-full mb-4">
              <textarea
                id="description"
                rows={10}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 pr-12 text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-shadow duration-200"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-label={`แก้ไขคำอธิบายสำหรับวิดีโอ`}
              />
              {isTTSSupported && description.trim() && (
                <button
                  type="button"
                  onClick={() => isDescriptionSpeaking ? cancelDescriptionSpeech() : speakDescription(description)}
                  className="absolute top-3 right-3 p-2 rounded-full bg-gray-700/50 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors z-10"
                  aria-label={isDescriptionSpeaking ? 'หยุดการบรรยาย' : 'เริ่มการบรรยายข้อความ'}
                >
                  {isDescriptionSpeaking ? (
                    <SpeakerXMarkIcon className="w-5 h-5" />
                  ) : (
                    <SpeakerWaveIcon className="w-5 h-5" />
                  )}
                </button>
              )}
            </div>
            <OptionSelector
              label="อัตราส่วนภาพ"
              labelId="aspect-ratio-label"
              options={ASPECT_RATIO_OPTIONS}
              value={aspectRatio}
              onChange={setAspectRatio}
              gridColsClass="grid-cols-5"
            />
            <DurationSelector
              value={duration}
              onChange={setDuration}
              min={2}
              max={16}
            />
            <OptionSelector
              label="สไตล์ภาพยนตร์"
              labelId="cinematic-style-label"
              options={CINEMATIC_STYLE_OPTIONS}
              value={style}
              onChange={setStyle}
              gridColsClass="grid-cols-2 sm:grid-cols-3"
              className="mt-4"
            />
            <ToggleSwitch
              id="narration-enabled-edit"
              label="เพิ่มเสียงบรรยาย"
              checked={narrationEnabled}
              onChange={setNarrationEnabled}
              className="mt-4"
            />
          </div>
        </main>

        <footer className="flex justify-end gap-4 mt-4">
          <button
            onClick={onCancel}
            className="px-6 py-2 rounded-lg bg-gray-600 hover:bg-gray-700 text-white font-semibold transition-colors">
            ยกเลิก
          </button>
          <button
            onClick={handleSave}
            className="px-6 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold transition-colors">
            สร้างวิดีโอใหม่
          </button>
        </footer>
      </div>
    </div>
  );
};