const CONTENT_API_BASE_URL =
  import.meta.env.VITE_DRAMABOX_API_BASE_URL ||
  "https://dramabox.sansekai.my.id/api";

const DECRYPT_API_BASE_URL =
  import.meta.env.VITE_DECRYPT_API_BASE_URL ||
  "https://api.sansekai.my.id/api";

const DOWNLOAD_API_BASE_URL =
  import.meta.env.VITE_DOWNLOAD_API_BASE_URL ||
  "http://127.0.0.1:5000";

const decryptCache = new Map();

const MOVIE_FALLBACK = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
  <rect width="300" height="420" fill="#0f172a"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        fill="#94a3b8" font-size="24" font-family="Arial, sans-serif">
    No Image
  </text>
</svg>
` )}`;

const EPISODE_FALLBACK = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90" viewBox="0 0 160 90">
  <rect width="160" height="90" fill="#0f172a"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        fill="#94a3b8" font-size="14" font-family="Arial, sans-serif">
    Episode
  </text>
</svg>
` )}`;

function buildApiUrl(baseUrl, path) {
  return `${baseUrl}${path}`;
}

async function request(path) {
  const res = await fetch(buildApiUrl(CONTENT_API_BASE_URL, path), {
    headers: { accept: "application/json, text/plain, */*" },
  });

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`);
  }

  return await res.json();
}

function extractArray(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.data)) return data.data;
  if (Array.isArray(data.result)) return data.result;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.list)) return data.list;
  if (Array.isArray(data.movies)) return data.movies;
  if (Array.isArray(data.chapters)) return data.chapters;
  if (Array.isArray(data.episodes)) return data.episodes;

  if (data.data && Array.isArray(data.data.items)) return data.data.items;
  if (data.data && Array.isArray(data.data.results)) return data.data.results;
  if (data.data && Array.isArray(data.data.list)) return data.data.list;
  if (data.data && Array.isArray(data.data.movies)) return data.data.movies;
  if (data.data && Array.isArray(data.data.chapters)) return data.data.chapters;
  if (data.data && Array.isArray(data.data.episodes)) return data.data.episodes;

  if (data.result && Array.isArray(data.result.items)) return data.result.items;
  if (data.result && Array.isArray(data.result.results)) return data.result.results;
  if (data.result && Array.isArray(data.result.list)) return data.result.list;
  if (data.result && Array.isArray(data.result.movies)) return data.result.movies;
  if (data.result && Array.isArray(data.result.chapters)) return data.result.chapters;
  if (data.result && Array.isArray(data.result.episodes)) return data.result.episodes;

  return [];
}

function normalizeMovie(item, index = 0) {
  return {
    id: item.bookId || item.bookid || item.id || `movie-${index}`,
    title:
      item.bookName ||
      item.book_title ||
      item.title ||
      item.name ||
      "Untitled",
    cover:
      item.coverWap ||
      item.cover ||
      item.thumbnail ||
      item.poster ||
      item.image ||
      MOVIE_FALLBACK,
    views:
      item.playCount ||
      item.play_count ||
      item.views ||
      item.view ||
      "-",
    episodes:
      item.chapterCount ||
      item.chapter_count ||
      item.episodes ||
      item.total_episode ||
      item.totalEpisode ||
      0,
    description:
      item.introduction ||
      item.description ||
      item.desc ||
      "No description.",
    raw: item,
  };
}

function isVideoLike(value) {
  if (typeof value !== "string" || !value) return false;
  const v = value.toLowerCase();

  return (
    v.startsWith("http://") ||
    v.startsWith("https://") ||
    v.includes(".m3u8") ||
    v.includes(".mp4") ||
    v.includes("/play") ||
    v.includes("video")
  );
}

function normalizeUrl(value) {
  if (typeof value !== "string") return "";

  const v = value.trim();
  if (!v) return "";

  if (v.startsWith("http://") || v.startsWith("https://")) return v;
  if (v.startsWith("//")) return `https:${v}`;

  if (
    (v.includes(".mp4") ||
      v.includes(".m3u8") ||
      v.includes(".jpg") ||
      v.includes(".jpeg") ||
      v.includes(".png") ||
      v.includes(".webp")) &&
    !v.startsWith("/")
  ) {
    return `https://${v}`;
  }

  return "";
}

function isPlayableVideoUrl(value) {
  const url = normalizeUrl(value);
  if (!url) return false;

  return url.includes(".mp4") || url.includes(".m3u8");
}

function isImageUrl(value) {
  const url = normalizeUrl(value);
  if (!url) return false;

  return (
    url.includes(".jpg") ||
    url.includes(".jpeg") ||
    url.includes(".png") ||
    url.includes(".webp") ||
    url.includes(".mp4.jpg")
  );
}

function findDeepPlayableUrl(obj, depth = 0) {
  if (!obj || depth > 6) return "";

  if (typeof obj === "string") {
    return isPlayableVideoUrl(obj) ? normalizeUrl(obj) : "";
  }

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findDeepPlayableUrl(item, depth + 1);
      if (found) return found;
    }
    return "";
  }

  if (typeof obj === "object") {
    const priorityKeys = [
      "url",
      "videoUrl",
      "video_url",
      "playUrl",
      "play_url",
      "streamUrl",
      "stream_url",
      "m3u8",
      "mp4",
      "src",
      "file",
      "playPath",
      "play_path",
    ];

    for (const key of priorityKeys) {
      if (key in obj) {
        const found = findDeepPlayableUrl(obj[key], depth + 1);
        if (found) return found;
      }
    }

    for (const value of Object.values(obj)) {
      const found = findDeepPlayableUrl(value, depth + 1);
      if (found) return found;
    }
  }

  return "";
}

function findDeepImageUrl(obj, depth = 0) {
  if (!obj || depth > 6) return "";

  if (typeof obj === "string") {
    return isImageUrl(obj) ? normalizeUrl(obj) : "";
  }

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findDeepImageUrl(item, depth + 1);
      if (found) return found;
    }
    return "";
  }

  if (typeof obj === "object") {
    const priorityKeys = [
      "chapterImg",
      "coverWap",
      "cover",
      "thumbnail",
      "image",
      "pic",
      "poster",
      "snapshot",
    ];

    for (const key of priorityKeys) {
      if (key in obj) {
        const found = findDeepImageUrl(obj[key], depth + 1);
        if (found) return found;
      }
    }

    for (const value of Object.values(obj)) {
      const found = findDeepImageUrl(value, depth + 1);
      if (found) return found;
    }
  }

  return "";
}

function isDecryptStreamUrl(url = "") {
  return url.includes("/dramabox/decrypt-stream?url=");
}

function readStreamUrl(payload) {
  return normalizeUrl(
    payload?.streamUrl ||
      payload?.data?.streamUrl ||
      payload?.result?.streamUrl ||
      payload?.data?.result?.streamUrl
  );
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function decryptVideoUrl(sourceUrl) {
  const normalizedUrl = normalizeUrl(sourceUrl);

  if (!normalizedUrl) {
    throw new Error("Invalid video URL.");
  }

  if (isDecryptStreamUrl(normalizedUrl)) {
    return normalizedUrl;
  }

  if (decryptCache.has(normalizedUrl)) {
    return decryptCache.get(normalizedUrl);
  }

  const response = await fetch(
    buildApiUrl(
      DECRYPT_API_BASE_URL,
      `/dramabox/decrypt?url=${encodeURIComponent(normalizedUrl)}`
    ),
    {
      headers: { accept: "application/json, text/plain, */*" },
    }
  );

  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    throw new Error(
      payload?.message || `Decrypt API error: ${response.status}`
    );
  }

  const streamUrl = readStreamUrl(payload);

  if (!streamUrl) {
    throw new Error(
      payload?.message || "Decrypt API did not return streamUrl."
    );
  }

  decryptCache.set(normalizedUrl, streamUrl);
  return streamUrl;
}

function normalizeEpisode(item, index = 0) {
  const playUrl =
    findDeepPlayableUrl(item.cdnList) || findDeepPlayableUrl(item) || "";

  const thumbnail =
    normalizeUrl(item.chapterImg) ||
    findDeepImageUrl(item.cdnList) ||
    findDeepImageUrl(item) ||
    EPISODE_FALLBACK;

  return {
    id: item.chapterId || item.chapter_id || item.id || `ep-${index}`,
    title:
      item.chapterName ||
      item.chapter_name ||
      item.title ||
      item.name ||
      `EP ${item.chapterNum || item.chapter_num || index + 1}`,
    thumbnail,
    playUrl,
    downloadUrl: playUrl,
    streamUrl: "",
    raw: item,
  };
}

export async function getCollection(type = "trending") {
  const pathMap = {
    trending: "/dramabox/trending",
    latest: "/dramabox/latest",
    vip: "/dramabox/vip",
    randomdrama: "/dramabox/randomdrama",
    foryou: "/dramabox/foryou",
    populersearch: "/dramabox/populersearch",
    dubindo: "/dramabox/dubindo?classify=terpopuler&page=1",
  };

  const data = await request(pathMap[type] || "/dramabox/trending");
  return extractArray(data).map(normalizeMovie);
}

export async function searchMovies(keyword) {
  const data = await request(
    `/dramabox/search?query=${encodeURIComponent(keyword)}`
  );
  return extractArray(data).map(normalizeMovie);
}

export async function getMovieDetail(bookId) {
  const data = await request(
    `/dramabox/detail?bookId=${encodeURIComponent(bookId)}`
  );

  const detail =
    data.data?.[0] || data.result?.[0] || data.data || data.result || data;

  return normalizeMovie(detail);
}

export async function getAllEpisodes(bookId) {
  const data = await request(
    `/dramabox/allepisode?bookId=${encodeURIComponent(bookId)}`
  );

  return extractArray(data).map(normalizeEpisode);
}

export function getDownloadServerBaseUrl() {
  return DOWNLOAD_API_BASE_URL;
}

export { MOVIE_FALLBACK, EPISODE_FALLBACK };
