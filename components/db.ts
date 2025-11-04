/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {openDB, DBSchema} from 'idb';
import {Video} from '../types';

const DB_NAME = 'SoluntraDB';
const STORE_NAME = 'userVideos';
const DB_VERSION = 1;

interface SoluntraDB extends DBSchema {
  [STORE_NAME]: {
    key: string;
    value: Video;
    indexes: {'by-date': number};
  };
}

const dbPromise = openDB<SoluntraDB>(DB_NAME, DB_VERSION, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      const store = db.createObjectStore(STORE_NAME, {keyPath: 'id'});
      store.createIndex('by-date', 'createdAt');
    }
  },
});

/**
 * Retrieves all user-generated videos from IndexedDB, sorted with the newest first.
 * @returns A promise that resolves to an array of videos.
 */
export async function getAllUserVideos(): Promise<Video[]> {
  // Use the index to get videos sorted by date, descending.
  return (await dbPromise).getAllFromIndex(STORE_NAME, 'by-date', undefined, 'prev');
}

/**
 * Adds a new video to the IndexedDB.
 * @param video The video object to add.
 * @returns A promise that resolves when the video is added.
 */
export async function addUserVideo(video: Video): Promise<void> {
  await (await dbPromise).put(STORE_NAME, video);
}
