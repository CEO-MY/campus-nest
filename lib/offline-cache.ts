"use client";

const DB_NAME = "campusnest_offline_db";
const DB_VERSION = 1;
const ROOMS_LIST_STORE = "rooms_list";
const ROOM_DETAIL_STORE = "room_details";

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(ROOMS_LIST_STORE)) {
          db.createObjectStore(ROOMS_LIST_STORE);
        }
        if (!db.objectStoreNames.contains(ROOM_DETAIL_STORE)) {
          db.createObjectStore(ROOM_DETAIL_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedRooms<T>(rooms: T[]): Promise<void> {
  try {
    localStorage.setItem("campusnest_cached_rooms", JSON.stringify(rooms));
  } catch {}
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ROOMS_LIST_STORE, "readwrite");
      tx.objectStore(ROOMS_LIST_STORE).put(rooms, "latest");
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedRooms<T>(): Promise<T[] | null> {
  const db = await openOfflineDb();
  if (db) {
    const fromIdb = await new Promise<T[] | null>((resolve) => {
      try {
        const tx = db.transaction(ROOMS_LIST_STORE, "readonly");
        const req = tx.objectStore(ROOMS_LIST_STORE).get("latest");
        req.onsuccess = () => resolve((req.result as T[]) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (fromIdb && fromIdb.length > 0) return fromIdb;
  }

  try {
    const raw = localStorage.getItem("campusnest_cached_rooms");
    return raw ? (JSON.parse(raw) as T[]) : null;
  } catch {
    return null;
  }
}

export async function saveCachedRoomDetail<T>(
  roomId: string,
  room: T
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ROOM_DETAIL_STORE, "readwrite");
      tx.objectStore(ROOM_DETAIL_STORE).put(room, roomId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedRoomDetail<T>(
  roomId: string
): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(ROOM_DETAIL_STORE, "readonly");
      const req = tx.objectStore(ROOM_DETAIL_STORE).get(roomId);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
