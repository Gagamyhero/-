/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
/**
 * Interface defining the structure of a video object, including its ID, URL,
 * title, and description.
 */
export interface Video {
  id: string;
  videoUrl: string;
  title: string;
  description: string;
  duration?: number;
  aspectRatio?: string;
  narrationEnabled?: boolean;
  createdAt?: number;
}

/**
 * Interface defining the structure of a generated image object.
 */
export interface GeneratedImage {
  id: string;
  imageUrl: string;
  prompt: string;
  createdAt: number;
}
