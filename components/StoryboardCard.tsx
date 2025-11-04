
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useState} from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DocumentDuplicateIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
} from './icons';
import {useTTS} from '../hooks/useTTS';

interface StoryboardCardProps {
  sceneNumber: number;
  prompt: string;
  onPromptChange: (newPrompt: string) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

/**
 * A collapsible card component for displaying and editing a single storyboard scene.
 */
export const StoryboardCard: React.FC<StoryboardCardProps> = ({
  sceneNumber,
  prompt,
  onPromptChange,
  isExpanded,
  onToggleExpand,
}) => {
  const [isCopied, setIsCopied] = useState(false);
  const {
    isSpeaking: isSceneSpeaking,
    isSupported: isTTSSupported,
    speak: speakScene,
    cancel: cancelSceneSpeech,
  } = useTTS();

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent toggling expand when clicking copy
    if (!navigator.clipboard) return;

    navigator.clipboard.writeText(prompt).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  return (
    <div className={`bg-gray-900/50 border rounded-lg transition-all duration-300 ${isExpanded ? 'border-indigo-500 shadow-lg shadow-indigo-500/10' : 'border-gray-700 hover:shadow-md'}`}>
      <button
        type="button"
        className="w-full flex justify-between items-center p-3 cursor-pointer text-left"
        onClick={onToggleExpand}
        aria-expanded={isExpanded}
        aria-controls={`scene-content-${sceneNumber}`}>
        <h3 className="font-semibold text-gray-200">ฉากที่ {sceneNumber}</h3>
        <div className="flex items-center gap-2">
           <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-full text-gray-400 hover:bg-gray-700 hover:text-white transition-colors"
            aria-label="คัดลอกข้อความ"
            title="คัดลอกข้อความ"
            >
            {isCopied ? (
              <CheckIcon className="w-5 h-5 text-green-400" />
            ) : (
              <DocumentDuplicateIcon className="w-5 h-5" />
            )}
          </button>
          <div
            aria-hidden="true"
            className="p-1 rounded-full">
            {isExpanded ? (
              <ChevronUpIcon className="w-5 h-5 text-gray-400" />
            ) : (
              <ChevronDownIcon className="w-5 h-5 text-gray-400" />
            )}
          </div>
        </div>
      </button>
      <div className={`overflow-hidden transition-[max-height] duration-500 ease-in-out ${isExpanded ? 'max-h-96' : 'max-h-0'}`}>
        <div id={`scene-content-${sceneNumber}`} className="p-3 pt-0 relative">
          <textarea
            className="w-full bg-gray-900 border border-gray-600 rounded-lg p-2 pr-12 text-gray-200 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-shadow duration-200"
            rows={4}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onClick={(e) => e.stopPropagation()} // Prevent card from collapsing when clicking textarea
            aria-label={`ข้อความสำหรับฉากที่ ${sceneNumber}`}
          />
          {isTTSSupported && prompt.trim() && (
            <button
              type="button"
              onClick={(e) => {
                  e.stopPropagation();
                  isSceneSpeaking ? cancelSceneSpeech() : speakScene(prompt);
              }}
              className="absolute top-2 right-2 p-2 rounded-full bg-gray-700/50 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors z-10"
              aria-label={isSceneSpeaking ? 'หยุดการบรรยาย' : 'เริ่มการบรรยายข้อความ'}
            >
              {isSceneSpeaking ? (
                <SpeakerXMarkIcon className="w-5 h-5" />
              ) : (
                <SpeakerWaveIcon className="w-5 h-5" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
