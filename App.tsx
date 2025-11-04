

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, {useEffect, useState, useMemo} from 'react';
import {EditVideoPage} from './components/EditVideoPage';
import {ErrorModal} from './components/ErrorModal';
import {
  FilmIcon,
  SparklesIcon,
  VideoCameraIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  PhotoIcon,
} from './components/icons';
import {MontagePage} from './components/MontagePage';
import {Option, OptionSelector} from './components/OptionSelector';
import {SavingProgressPage} from './components/SavingProgressPage';
import {StoryboardCard} from './components/StoryboardCard';
import {ToggleSwitch} from './components/ToggleSwitch';
import {VideoGrid} from './components/VideoGrid';
import {VideoPlayer} from './components/VideoPlayer';
import {CINEMATIC_STYLES, MOCK_VIDEOS, RATIOS} from './constants';
import {Video, GeneratedImage} from './types';
import {getVideoDuration} from './components/utils';
import {useTTS} from './hooks/useTTS';

// FIX: Import necessary response types from @google/genai
import {
  GeneratedVideo,
  GoogleGenAI,
  Type,
  GenerateContentResponse,
  GenerateImagesResponse,
  GenerateVideosOperation,
} from '@google/genai';
import {addUserVideo, getAllUserVideos} from './components/db';
import {ImageGrid} from './components/ImageGrid';

const VEO_MODEL_NAME = 'veo-2.0-generate-001';
const GEMINI_MODEL_NAME = 'gemini-2.5-flash';
const IMAGEN_MODEL_NAME = 'imagen-4.0-generate-001';

const ai = new GoogleGenAI({apiKey: process.env.API_KEY});

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 2000;

const SORT_OPTIONS = [
  {value: 'date-desc', label: 'ใหม่ที่สุด'},
  {value: 'date-asc', label: 'เก่าที่สุด'},
  {value: 'title-asc', label: 'ชื่อ (ก-ฮ)'},
  {value: 'title-desc', label: 'ชื่อ (ฮ-ก)'},
  {value: 'duration-desc', label: 'ยาวที่สุด'},
  {value: 'duration-asc', label: 'สั้นที่สุด'},
];

// ---

/**
 * A utility function to wrap an API call with retry logic, specifically for rate limiting errors.
 * @param apiCall The async function to call.
 * @returns The result of the apiCall.
 */
async function withRetry<T>(apiCall: () => Promise<T>): Promise<T> {
  let lastError: any = null;

  for (let i = 0; i < MAX_RETRIES; i++) {
    try {
      return await apiCall();
    } catch (error) {
      lastError = error;
      let isRateLimitError = false;
      const errorMessage = error instanceof Error ? error.message : String(error);

      try {
        const errorObj = JSON.parse(errorMessage);
        if (
          errorObj.error &&
          (errorObj.error.status === 'RESOURCE_EXHAUSTED' ||
            errorObj.error.code === 429)
        ) {
          isRateLimitError = true;
        }
      } catch (e) {
        // Not a JSON error.
      }

      if (isRateLimitError && i < MAX_RETRIES - 1) {
        const backoffTime =
          INITIAL_BACKOFF_MS * Math.pow(2, i) + Math.random() * 1000; // Add jitter
        console.log(
          `Rate limit exceeded. Retrying attempt ${i + 2} in ${Math.round(
            backoffTime,
          )}ms...`,
        );
        await new Promise((resolve) => setTimeout(resolve, backoffTime));
      } else {
        throw error;
      }
    }
  }
  throw lastError;
}

function bloblToBase64(blob: Blob) {
  return new Promise<string>(async (resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      resolve(url.split(',')[1]);
    };
    reader.readAsDataURL(blob);
  });
}

// ---

async function generateVideoFromText(
  prompt: string,
  aspectRatio: string,
  durationSecs: number,
  stylePrefix: string,
  numberOfVideos = 1,
): Promise<string[]> {
  const finalPrompt = stylePrefix ? `${stylePrefix} ${prompt}` : prompt;

  // FIX: Explicitly type the API call response to avoid 'unknown' type from withRetry.
  const operation: GenerateVideosOperation = await withRetry(() =>
    ai.models.generateVideos({
      model: VEO_MODEL_NAME,
      prompt: finalPrompt,
      config: {
        numberOfVideos,
        aspectRatio,
        durationSeconds: durationSecs,
      },
    }),
  );

  let polledOperation = operation;
  while (!polledOperation.done) {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    console.log('...Generating...');
    polledOperation = await ai.operations.getVideosOperation({
      operation: polledOperation,
    });
  }

  if (polledOperation.error) {
    // The error object has code and message fields.
    // Stringify to be compatible with the parsing logic.
    throw new Error(JSON.stringify({error: polledOperation.error}));
  }

  if (polledOperation.response) {
    const videos = polledOperation.response?.generatedVideos;
    if (videos === undefined || videos.length === 0) {
      // This can happen if the prompt is flagged by safety policies.
      throw new Error('CONTENT_POLICY_VIOLATION');
    }

    return await Promise.all(
      videos.map(async (generatedVideo: GeneratedVideo) => {
        const url = decodeURIComponent(generatedVideo.video.uri);
        const res = await fetch(`${url}&key=${process.env.API_KEY}`);
        if (!res.ok) {
          throw new Error(
            `Failed to fetch video: ${res.status} ${res.statusText}`,
          );
        }
        const blob = await res.blob();
        return bloblToBase64(blob);
      }),
    );
  } else {
    throw new Error(
      'No videos were generated by the API. The operation may have failed without specific error details.',
    );
  }
}

async function generateImageFromText(
  prompt: string,
  aspectRatio: string,
  stylePrefix: string,
  numberOfImages = 1,
): Promise<string[]> {
  const finalPrompt = stylePrefix ? `${stylePrefix} ${prompt}` : prompt;

  // FIX: Explicitly type the API call response to avoid 'unknown' type from withRetry.
  const response: GenerateImagesResponse = await withRetry(() =>
    ai.models.generateImages({
      model: IMAGEN_MODEL_NAME,
      prompt: finalPrompt,
      config: {
        numberOfImages,
        aspectRatio,
        outputMimeType: 'image/png',
      },
    }),
  );

  if (!response.generatedImages || response.generatedImages.length === 0) {
    // This can happen if the prompt is flagged by safety policies.
    throw new Error('CONTENT_POLICY_VIOLATION');
  }

  return response.generatedImages.map(
    (generatedImage) => generatedImage.image.imageBytes,
  );
}

async function improvePrompt(prompt: string): Promise<string> {
  try {
    // FIX: Explicitly type the API call response to avoid 'unknown' type from withRetry.
    const response: GenerateContentResponse = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction: `คุณคือผู้เชี่ยวชาญในการเขียนข้อความสร้างสรรค์และสื่อความหมายสำหรับโมเดล AI แปลงข้อความเป็นวิดีโอ กรุณาเขียนข้อความของผู้ใช้ใหม่ให้มีความสดใส มีรายละเอียด และเหมือนฉากในภาพยนตร์มากขึ้น ผลลัพธ์ที่ได้ควรเป็นเฉพาะข้อความที่ปรับปรุงแล้วเท่านั้น โดยไม่มีคำนำหรือคำอธิบายใดๆ`,
        },
      }),
    );
    if (response.promptFeedback?.blockReason) {
      console.error(
        'Prompt improvement blocked by content policy:',
        response.promptFeedback.blockReason,
      );
      throw new Error('CONTENT_POLICY_VIOLATION');
    }

    if (!response.text) {
      console.error('API response for improving prompt was empty.', response);
      throw new Error('API returned an empty response.');
    }
    return response.text.trim();
  } catch (e) {
    console.error('Failed to improve prompt:', e);
    // Re-throw original error to be handled by the caller
    throw e;
  }
}

async function createStoryFromIdea(prompt: string): Promise<string[]> {
  try {
    // FIX: Explicitly type the API call response to avoid 'unknown' type from withRetry.
    const response: GenerateContentResponse = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL_NAME,
        contents: `สร้างเรื่องราวจากไอเดียนี้: ${prompt}`,
        config: {
          systemInstruction: `คุณคือนักเล่านิทานและนักเขียนบทภาพยนตร์ผู้เชี่ยวชาญ งานของคุณคือรับ "ไอเดีย" เรื่องราวของผู้ใช้ แล้วสร้างสรรค์เป็นเรื่องสั้นที่มีสี่ฉากที่แตกต่างกัน ต่อเนื่องกัน และอธิบายภาพได้อย่างชัดเจนสำหรับโมเดล AI แปลงข้อความเป็นวิดีโอ คำอธิบายแต่ละฉากควรเป็นย่อหน้าที่กระชับและเน้นที่การกระทำภาพ การตั้งค่า และอารมณ์ของตัวละคร ส่งออกอ็อบเจ็กต์ JSON ที่มีคีย์เดียว "scenes" ซึ่งเป็นอาร์เรย์ของสตริงสี่สตริง โดยแต่ละสตริงคือคำอธิบายฉาก`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                  description:
                    'คำอธิบายฉากที่กระชับและเน้นภาพสำหรับโมเดลแปลงข้อความเป็นวิดีโอ',
                },
              },
            },
          },
        },
      }),
    );

    if (response.promptFeedback?.blockReason) {
      console.error(
        'Story creation blocked by content policy:',
        response.promptFeedback.blockReason,
      );
      throw new Error('CONTENT_POLICY_VIOLATION');
    }

    if (!response.text) {
      console.error('API response for story creation was empty.', response);
      throw new Error('API returned an empty response.');
    }
    const jsonStr = response.text.trim();
    const result = JSON.parse(jsonStr);
    if (result.scenes && Array.isArray(result.scenes) && result.scenes.length > 0) {
      return result.scenes.slice(0, 4); // Ensure we only get 4 scenes
    }
    throw new Error('Invalid story format received.');
  } catch (e) {
    console.error('Failed to create story:', e);
    // Re-throw original error to be handled by the caller
    throw e;
  }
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
 * Main component for the Veo3 Gallery app.
 * It manages the state of videos, playing videos, editing videos and error handling.
 */
export const App: React.FC = () => {
  const [videos, setVideos] = useState<Video[]>([]);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [playingVideo, setPlayingVideo] = useState<Video | null>(null);
  const [editingVideo, setEditingVideo] = useState<Video | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savingTitle, setSavingTitle] = useState('กำลังสร้างวิดีโอของคุณ...');
  const [generationError, setGenerationError] = useState<string[] | null>(
    null,
  );

  // Creation State
  const [creationMode, setCreationMode] = useState<'video' | 'image'>('video');

  // Video Creation State
  const [newPrompt, setNewPrompt] = useState('');
  const [newVideoAspectRatio, setNewVideoAspectRatio] = useState('16:9');
  const [newVideoDuration, setNewVideoDuration] = useState(8);
  const [newVideoStyle, setNewVideoStyle] = useState('none');
  const [newVideoNarration, setNewVideoNarration] = useState(false);
  const [isImprovingPrompt, setIsImprovingPrompt] = useState(false);

  // Image Creation State
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageAspectRatio, setImageAspectRatio] = useState('1:1');
  const [imageStyle, setImageStyle] = useState('none');
  const [isImprovingImagePrompt, setIsImprovingImagePrompt] = useState(false);

  // Short Film Mode State
  const [isShortFilmMode, setIsShortFilmMode] = useState(false);
  const [storyboardPrompts, setStoryboardPrompts] = useState<string[]>([]);
  const [expandedScenes, setExpandedScenes] = useState<Set<number>>(new Set());
  const [isCreatingStory, setIsCreatingStory] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);

  // Montage Mode State
  const [selectedVideos, setSelectedVideos] = useState<string[]>([]);
  const [isCreatingMontage, setIsCreatingMontage] = useState(false);
  const {
    isSpeaking: isPromptSpeaking,
    isSupported: isTTSSupported,
    speak: speakPrompt,
    cancel: cancelPromptSpeech,
  } = useTTS();

  // Gallery State
  const [sortOrder, setSortOrder] = useState('date-desc');

  useEffect(() => {
    const loadVideos = async () => {
      try {
        const userVideos = await getAllUserVideos();
        setVideos([...userVideos, ...MOCK_VIDEOS]);
      } catch (error) {
        console.error('Failed to load videos from IndexedDB:', error);
        setVideos(MOCK_VIDEOS);
      }
    };
    loadVideos();
  }, []);

  const addNewVideo = (newVideo: Video) => {
    setVideos((currentVideos) => [newVideo, ...currentVideos]);
    setPlayingVideo(newVideo);

    // Persist to IndexedDB without blocking UI.
    addUserVideo(newVideo).catch((error) => {
      console.error('Failed to save video to IndexedDB:', error);
      // Here you could add a user-facing error message if persistence is critical.
    });
  };

  /**
   * Centralized handler for parsing and displaying API errors.
   */
  const handleApiError = (
    error: unknown,
    context: 'video' | 'story' | 'prompt' | 'image',
  ) => {
    console.error(`API Error during ${context} generation:`, error);
    const errorMessage = error instanceof Error ? error.message : String(error);

    let primaryMessage = 'โปรดตรวจสอบคีย์ API และการตั้งค่าโปรเจกต์ของคุณ';
    let detailedMessage = errorMessage;

    // Standardize error checks
    if (errorMessage.includes('CONTENT_POLICY_VIOLATION')) {
      const contextNoun =
        context === 'video'
          ? 'วิดีโอ'
          : context === 'story'
          ? 'เรื่องราว'
          : context === 'image'
          ? 'รูปภาพ'
          : 'ข้อความ';
      primaryMessage = `ไม่สามารถสร้าง${contextNoun}ได้`;
      detailedMessage =
        'เนื้อหาของข้อความของคุณอาจละเมิดนโยบายความปลอดภัยของเรา โปรดลองปรับเปลี่ยนข้อความของคุณ';
    } else {
      try {
        const errorObj = JSON.parse(errorMessage);
        const status = errorObj.error?.status;
        const message = errorObj.error?.message || errorMessage;

        if (status === 'RESOURCE_EXHAUSTED' || errorObj.error?.code === 429) {
          primaryMessage = 'ใช้งานเกินโควต้า';
          detailedMessage =
            'คุณได้ส่งคำขอเกินขีดจำกัดแล้ว โปรดรอสักครู่ก่อนลองอีกครั้ง หรือตรวจสอบแผนการใช้งานของคุณ';
        } else if (message.includes('API key not valid')) {
          primaryMessage = 'คีย์ API ไม่ถูกต้อง';
          detailedMessage = 'โปรดตรวจสอบคีย์ API ของคุณในการตั้งค่า';
        } else if (message) {
          detailedMessage = message;
        }
      } catch (parseError) {
        // Not a JSON error message, use the raw message.
      }
    }

    const contextTitle =
      context === 'video'
        ? 'การสร้างวิดีโอล้มเหลว'
        : context === 'story'
        ? 'การสร้างเรื่องราวล้มเหลว'
        : context === 'image'
        ? 'การสร้างรูปภาพล้มเหลว'
        : 'การปรับปรุงล้มเหลว';

    setGenerationError([
      contextTitle,
      primaryMessage,
      `รายละเอียด: ${detailedMessage}`,
    ]);
  };

  const handlePlayVideo = (video: Video) => {
    setPlayingVideo(video);
  };

  const handleClosePlayer = () => {
    setPlayingVideo(null);
  };

  const handleStartEdit = (video: Video) => {
    setPlayingVideo(null); // Close player
    setEditingVideo(video); // Open edit page
  };

  const handleCancelEdit = () => {
    setEditingVideo(null); // Close edit page, return to grid
  };

  const handleSaveEdit = async (
    originalVideo: Video,
    newAspectRatio: string,
    newDuration: number,
    newStyle: string,
    narrationEnabled: boolean,
  ) => {
    setEditingVideo(null);
    setSavingTitle('กำลังสร้างวิดีโอรีมิกซ์ของคุณ...');
    setIsSaving(true);
    setGenerationError(null);

    try {
      const promptText = originalVideo.description;
      const stylePrefix =
        CINEMATIC_STYLES.find((s) => s.value === newStyle)?.prefix ?? '';
      console.log('Generating video...', promptText);
      const videoObjects = await generateVideoFromText(
        promptText,
        newAspectRatio,
        newDuration,
        stylePrefix,
        1, // Always generate 1 video for a remix
      );

      console.log('Generated video data received.');

      for (let i = 0; i < videoObjects.length; i++) {
        const mimeType = 'video/mp4';
        const videoSrc = videoObjects[i];
        const src = `data:${mimeType};base64,${videoSrc}`;

        const duration = await getVideoDuration(src);

        const newVideo: Video = {
          id: self.crypto.randomUUID(),
          title: `รีมิกซ์ของ "${originalVideo.title}"`,
          description: originalVideo.description,
          videoUrl: src,
          duration,
          aspectRatio: newAspectRatio,
          narrationEnabled,
          createdAt: Date.now(),
        };

        addNewVideo(newVideo);
      }
    } catch (error) {
      handleApiError(error, 'video');
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateFromScratch = async () => {
    const isReadyForGeneration = isShortFilmMode
      ? storyboardPrompts.every((p) => p.trim())
      : newPrompt.trim();
    if (!isReadyForGeneration || isSaving) return;

    setSavingTitle(
      isShortFilmMode
        ? 'กำลังสร้างหนังสั้น...'
        : 'กำลังสร้างวิดีโอของคุณ...',
    );
    setIsSaving(true);
    setGenerationError(null);

    try {
      const stylePrefix =
        CINEMATIC_STYLES.find((s) => s.value === newVideoStyle)?.prefix ?? '';
      const promptsToGenerate = isShortFilmMode ? storyboardPrompts : [newPrompt];
      const overallTitle = newPrompt;

      for (let i = 0; i < promptsToGenerate.length; i++) {
        if (isShortFilmMode) {
          setGenerationProgress({
            current: i + 1,
            total: promptsToGenerate.length,
          });
        }
        const promptText = promptsToGenerate[i];
        console.log(
          `Generating video ${i + 1}/${promptsToGenerate.length}...`,
          promptText,
        );

        const videoObjects = await generateVideoFromText(
          promptText,
          newVideoAspectRatio,
          newVideoDuration,
          stylePrefix,
          1, // Always generate 1 video per prompt
        );

        console.log('Generated video data received.');

        for (let j = 0; j < videoObjects.length; j++) {
          const mimeType = 'video/mp4';
          const videoSrc = videoObjects[j];
          const src = `data:${mimeType};base64,${videoSrc}`;
          const duration = await getVideoDuration(src);
          const title = isShortFilmMode
            ? `"${overallTitle.substring(0, 25)}${
                overallTitle.length > 25 ? '...' : ''
              }" (ฉากที่ ${i + 1})`
            : `"${promptText.substring(0, 40)}${
                promptText.length > 40 ? '...' : ''
              }"`;

          const newVideo: Video = {
            id: self.crypto.randomUUID(),
            title: title,
            description: promptText,
            videoUrl: src,
            duration,
            aspectRatio: newVideoAspectRatio,
            narrationEnabled: newVideoNarration,
            createdAt: Date.now(),
          };
          addNewVideo(newVideo);
        }
      }

      // Reset form after successful generation
      setNewPrompt('');
      setIsShortFilmMode(false);
      setStoryboardPrompts([]);
      setExpandedScenes(new Set());
      setNewVideoNarration(false);
    } catch (error) {
      handleApiError(error, 'video');
    } finally {
      setIsSaving(false);
      setGenerationProgress(null);
    }
  };

  const handleGenerateImage = async () => {
    if (!imagePrompt.trim() || isSaving) return;

    setSavingTitle('กำลังสร้างรูปภาพของคุณ...');
    setIsSaving(true);
    setGenerationError(null);

    try {
      const stylePrefix =
        CINEMATIC_STYLES.find((s) => s.value === imageStyle)?.prefix ?? '';

      const imageObjects = await generateImageFromText(
        imagePrompt,
        imageAspectRatio,
        stylePrefix,
        1,
      );

      console.log('Generated image data received.');

      const newImages: GeneratedImage[] = imageObjects.map((imageBase64) => {
        const src = `data:image/png;base64,${imageBase64}`;
        return {
          id: self.crypto.randomUUID(),
          imageUrl: src,
          prompt: imagePrompt,
          createdAt: Date.now(),
        };
      });

      setGeneratedImages((currentImages) => [...newImages, ...currentImages]);
      setImagePrompt('');
    } catch (error) {
      handleApiError(error, 'image');
    } finally {
      setIsSaving(false);
    }
  };

  const handleImproveNewPrompt = async () => {
    if (!newPrompt.trim() || isImprovingPrompt) return;
    setIsImprovingPrompt(true);
    try {
      const improved = await improvePrompt(newPrompt);
      setNewPrompt(improved);
    } catch (error) {
      handleApiError(error, 'prompt');
    } finally {
      setIsImprovingPrompt(false);
    }
  };

  const handleImproveImagePrompt = async () => {
    if (!imagePrompt.trim() || isImprovingImagePrompt) return;
    setIsImprovingImagePrompt(true);
    try {
      const improved = await improvePrompt(imagePrompt);
      setImagePrompt(improved);
    } catch (error) {
      handleApiError(error, 'prompt');
    } finally {
      setIsImprovingImagePrompt(false);
    }
  };

  const handleCreateStory = async () => {
    if (!newPrompt.trim() || isCreatingStory) return;
    setIsCreatingStory(true);
    setStoryboardPrompts([]);
    try {
      const scenes = await createStoryFromIdea(newPrompt);
      setStoryboardPrompts(scenes);
      setExpandedScenes(new Set([0])); // Expand the first scene by default
    } catch (error) {
      handleApiError(error, 'story');
    } finally {
      setIsCreatingStory(false);
    }
  };

  const handleStoryboardPromptChange = (index: number, value: string) => {
    const newPrompts = [...storyboardPrompts];
    newPrompts[index] = value;
    setStoryboardPrompts(newPrompts);
  };

  const handleToggleSelectVideo = (video: Video) => {
    setSelectedVideos((prev) =>
      prev.includes(video.id)
        ? prev.filter((id) => id !== video.id)
        : [...prev, video.id],
    );
  };

  const handleSaveMontage = (newVideo: Video) => {
    addNewVideo(newVideo);
    setIsCreatingMontage(false);
    setSelectedVideos([]);
  };

  const sortedVideos = useMemo(() => {
    const [key, direction] = sortOrder.split('-');
    return [...videos].sort((a, b) => {
      // Fallback values for sorting stability if properties are missing
      const aDate = a.createdAt ?? 0;
      const bDate = b.createdAt ?? 0;
      const aDuration = a.duration ?? 0;
      const bDuration = b.duration ?? 0;
      const aTitle = a.title ?? '';
      const bTitle = b.title ?? '';

      if (key === 'date') {
        return direction === 'asc' ? aDate - bDate : bDate - aDate;
      }
      if (key === 'title') {
        return direction === 'asc'
          ? aTitle.localeCompare(bTitle)
          : bTitle.localeCompare(aTitle);
      }
      if (key === 'duration') {
        return direction === 'asc'
          ? aDuration - bDuration
          : bDuration - aDuration;
      }
      return 0;
    });
  }, [videos, sortOrder]);

  if (isSaving) {
    return (
      <SavingProgressPage progress={generationProgress} title={savingTitle} />
    );
  }

  if (isCreatingMontage) {
    const videosForMontage = videos.filter((v) =>
      selectedVideos.includes(v.id),
    );
    return (
      <MontagePage
        videos={videosForMontage}
        onSave={handleSaveMontage}
        onCancel={() => setIsCreatingMontage(false)}
        onSetError={setGenerationError}
      />
    );
  }

  const isGenerateVideoDisabled = isShortFilmMode
    ? storyboardPrompts.length === 0 ||
      storyboardPrompts.some((p) => !p.trim()) ||
      isSaving
    : !newPrompt.trim() || isSaving;

  const isGenerateImageDisabled = !imagePrompt.trim() || isSaving;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      {editingVideo ? (
        <EditVideoPage
          video={editingVideo}
          onSave={handleSaveEdit}
          onCancel={handleCancelEdit}
          onImprovePrompt={improvePrompt}
        />
      ) : (
        <div className="mx-auto max-w-[1080px]">
          <header className="p-6 md:p-8 text-center">
            <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-purple-400 via-pink-500 to-red-500 text-transparent bg-clip-text inline-flex items-center gap-4">
              <VideoCameraIcon className="w-10 h-10 md:w-12 md:h-12" />
              <span>Soluntra</span>
            </h1>
            <p className="text-gray-400 mt-2 text-lg">
              เลือกวิดีโอเพื่อสร้างเวอร์ชันของคุณเอง
            </p>
          </header>
          <main className="px-4 md:px-8 pb-8">
            <div className="bg-gray-800/60 backdrop-blur-lg border border-white/10 rounded-lg p-6 mb-8 shadow-2xl">
              <div className="flex border-b border-gray-700 mb-4 -mx-6 px-6">
                <button
                  onClick={() => setCreationMode('video')}
                  className={`flex items-center gap-2 px-4 py-3 text-base font-semibold transition-colors focus:outline-none ${
                    creationMode === 'video'
                      ? 'text-purple-400 border-b-2 border-purple-400'
                      : 'text-gray-400 hover:text-white'
                  }`}>
                  <VideoCameraIcon className="w-5 h-5" />
                  <span>สร้างวิดีโอ</span>
                </button>
                <button
                  onClick={() => setCreationMode('image')}
                  className={`flex items-center gap-2 px-4 py-3 text-base font-semibold transition-colors focus:outline-none ${
                    creationMode === 'image'
                      ? 'text-purple-400 border-b-2 border-purple-400'
                      : 'text-gray-400 hover:text-white'
                  }`}>
                  <PhotoIcon className="w-5 h-5" />
                  <span>สร้างรูปภาพ</span>
                </button>
              </div>

              {creationMode === 'video' ? (
                <div className="animate-fade-in">
                  <h2 className="text-xl font-bold text-white mb-4">
                    สร้างวิดีโอของคุณเอง
                  </h2>
                  <div className="relative w-full mb-4">
                    <textarea
                      className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 pr-12 text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-shadow duration-200"
                      rows={isShortFilmMode ? 3 : 4}
                      placeholder={
                        isShortFilmMode
                          ? 'ป้อนไอเดียสำหรับหนังสั้น แล้วให้นักเล่านิทาน AI สร้างเรื่องราว...'
                          : 'อธิบายวิดีโอที่คุณต้องการสร้าง...'
                      }
                      value={newPrompt}
                      onChange={(e) => setNewPrompt(e.target.value)}
                      aria-label={
                        isShortFilmMode
                          ? 'ช่องป้อนข้อความสำหรับสร้างหนังสั้นใหม่'
                          : 'ช่องป้อนข้อความสำหรับสร้างวิดีโอใหม่'
                      }
                    />
                    {isTTSSupported && newPrompt.trim() && (
                      <button
                        type="button"
                        onClick={() =>
                          isPromptSpeaking
                            ? cancelPromptSpeech()
                            : speakPrompt(newPrompt)
                        }
                        className="absolute top-3 right-3 p-2 rounded-full bg-gray-700/50 hover:bg-gray-600 text-gray-300 hover:text-white transition-colors z-10"
                        aria-label={
                          isPromptSpeaking
                            ? 'หยุดการบรรยาย'
                            : 'เริ่มการบรรยายข้อความ'
                        }>
                        {isPromptSpeaking ? (
                          <SpeakerXMarkIcon className="w-5 h-5" />
                        ) : (
                          <SpeakerWaveIcon className="w-5 h-5" />
                        )}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center space-x-3 mb-4">
                    <input
                      type="checkbox"
                      id="short-film-mode"
                      checked={isShortFilmMode}
                      onChange={(e) => {
                        setIsShortFilmMode(e.target.checked);
                        if (!e.target.checked) {
                          setStoryboardPrompts([]);
                          setExpandedScenes(new Set());
                        }
                      }}
                      className="h-4 w-4 rounded border-gray-600 bg-gray-700 text-purple-600 focus:ring-purple-500"
                    />
                    <label
                      htmlFor="short-film-mode"
                      className="text-gray-300 font-medium">
                      สร้างหนังสั้น (4 ฉากต่อเนื่อง)
                    </label>
                  </div>

                  {isShortFilmMode && (
                    <div className="my-4 p-4 border border-gray-700 rounded-lg animate-fade-in">
                      <button
                        onClick={handleCreateStory}
                        disabled={
                          !newPrompt.trim() || isCreatingStory || isSaving
                        }
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 mb-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed text-sm">
                        {isCreatingStory ? (
                          <div className="w-5 h-5 border-2 border-dashed rounded-full animate-spin border-white"></div>
                        ) : (
                          <SparklesIcon className="w-5 h-5" />
                        )}
                        <span>สร้างเรื่องราว</span>
                      </button>
                      {storyboardPrompts.length > 0 && (
                        <div className="space-y-3">
                          {storyboardPrompts.map((prompt, index) => (
                            <StoryboardCard
                              key={index}
                              sceneNumber={index + 1}
                              prompt={prompt}
                              onPromptChange={(newPrompt) =>
                                handleStoryboardPromptChange(index, newPrompt)
                              }
                              isExpanded={expandedScenes.has(index)}
                              onToggleExpand={() => {
                                setExpandedScenes((prev) => {
                                  const newSet = new Set(prev);
                                  if (newSet.has(index)) {
                                    newSet.delete(index);
                                  } else {
                                    newSet.add(index);
                                  }
                                  return newSet;
                                });
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <OptionSelector
                    label="อัตราส่วนภาพ"
                    labelId="aspect-ratio-label"
                    options={ASPECT_RATIO_OPTIONS}
                    value={newVideoAspectRatio}
                    onChange={setNewVideoAspectRatio}
                    gridColsClass="grid-cols-5"
                  />
                  <DurationSelector
                    value={newVideoDuration}
                    onChange={setNewVideoDuration}
                    min={2}
                    max={16}
                  />
                  <OptionSelector
                    label="สไตล์ภาพยนตร์"
                    labelId="cinematic-style-label"
                    options={CINEMATIC_STYLE_OPTIONS}
                    value={newVideoStyle}
                    onChange={setNewVideoStyle}
                    gridColsClass="grid-cols-2 sm:grid-cols-3"
                    className="mt-4"
                  />
                  <ToggleSwitch
                    id="narration-enabled"
                    label="เพิ่มเสียงบรรยาย"
                    checked={newVideoNarration}
                    onChange={setNewVideoNarration}
                    className="mt-4"
                  />
                  <div className="flex justify-between items-center mt-6">
                    <button
                      onClick={handleImproveNewPrompt}
                      disabled={
                        !newPrompt.trim() || isSaving || isImprovingPrompt
                      }
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-600 hover:bg-gray-500 text-white font-semibold transition-colors disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed text-sm">
                      {isImprovingPrompt ? (
                        <div className="w-5 h-5 border-2 border-dashed rounded-full animate-spin border-white"></div>
                      ) : (
                        <SparklesIcon className="w-5 h-5" />
                      )}
                      <span>ปรับปรุงข้อความ</span>
                    </button>
                    <button
                      onClick={handleGenerateFromScratch}
                      disabled={isGenerateVideoDisabled}
                      className="px-6 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed">
                      สร้าง
                    </button>
                  </div>
                </div>
              ) : (
                <div className="animate-fade-in">
                  <h2 className="text-xl font-bold text-white mb-4">
                    สร้างรูปภาพของคุณเอง
                  </h2>
                  <div className="relative w-full mb-4">
                    <textarea
                      className="w-full bg-gray-900 border border-gray-700 rounded-lg p-3 pr-12 text-gray-200 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 transition-shadow duration-200"
                      rows={4}
                      placeholder="อธิบายรูปภาพที่คุณต้องการสร้าง..."
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      aria-label="ช่องป้อนข้อความสำหรับสร้างรูปภาพใหม่"
                    />
                  </div>

                  <OptionSelector
                    label="อัตราส่วนภาพ"
                    labelId="image-aspect-ratio-label"
                    options={ASPECT_RATIO_OPTIONS}
                    value={imageAspectRatio}
                    onChange={setImageAspectRatio}
                    gridColsClass="grid-cols-5"
                  />

                  <OptionSelector
                    label="สไตล์ภาพยนตร์"
                    labelId="image-cinematic-style-label"
                    options={CINEMATIC_STYLE_OPTIONS}
                    value={imageStyle}
                    onChange={setImageStyle}
                    gridColsClass="grid-cols-2 sm:grid-cols-3"
                    className="mt-4"
                  />

                  <div className="flex justify-between items-center mt-6">
                    <button
                      onClick={handleImproveImagePrompt}
                      disabled={
                        !imagePrompt.trim() || isSaving || isImprovingImagePrompt
                      }
                      className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-600 hover:bg-gray-500 text-white font-semibold transition-colors disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed text-sm">
                      {isImprovingImagePrompt ? (
                        <div className="w-5 h-5 border-2 border-dashed rounded-full animate-spin border-white"></div>
                      ) : (
                        <SparklesIcon className="w-5 h-5" />
                      )}
                      <span>ปรับปรุงข้อความ</span>
                    </button>
                    <button
                      onClick={handleGenerateImage}
                      disabled={isGenerateImageDisabled}
                      className="px-6 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-semibold transition-colors disabled:bg-gray-500 disabled:cursor-not-allowed">
                      สร้าง
                    </button>
                  </div>
                </div>
              )}
            </div>

            {generatedImages.length > 0 && (
              <div className="mb-12">
                <h2 className="text-2xl font-bold text-white mb-4">
                  รูปภาพที่สร้างขึ้น
                </h2>
                <ImageGrid images={generatedImages} />
              </div>
            )}

            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-4">
                <h2 className="text-2xl font-bold text-white">แกลเลอรีวิดีโอ</h2>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="sort-videos"
                    className="text-sm font-medium text-gray-300 sr-only">
                    เรียงตาม:
                  </label>
                  <select
                    id="sort-videos"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-purple-500 focus:border-purple-500 block p-2">
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                onClick={() => setIsCreatingMontage(true)}
                disabled={selectedVideos.length < 2}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition-colors disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed">
                <FilmIcon className="w-5 h-5" />
                <span>รวม ({selectedVideos.length}) วิดีโอ</span>
              </button>
            </div>

            <VideoGrid
              videos={sortedVideos}
              onPlayVideo={handlePlayVideo}
              onSelectVideo={handleToggleSelectVideo}
              selectedVideos={selectedVideos}
            />
          </main>
        </div>
      )}

      {playingVideo && (
        <VideoPlayer
          video={playingVideo}
          onClose={handleClosePlayer}
          onEdit={handleStartEdit}
        />
      )}

      {generationError && (
        <ErrorModal
          message={generationError}
          onClose={() => setGenerationError(null)}
          onSelectKey={async () => await window.aistudio?.openSelectKey()}
        />
      )}
    </div>
  );
};
