import express from "express";
import cors from "cors";
import archiver from "archiver";
import crypto from "crypto";
import { Readable } from "stream";

const app = express();
const PORT = Number(process.env.PORT || 5000);
const DECRYPT_API_BASE_URL =
  process.env.DECRYPT_API_BASE_URL || "https://api.sansekai.my.id/api";
const DOWNLOAD_PUBLIC_BASE_URL =
  process.env.DOWNLOAD_PUBLIC_BASE_URL || `http://127.0.0.1:${PORT}`;

app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use(express.urlencoded({ extended: true, limit: "20mb" }));

const singleDownloadJobs = new Map();
const zipDownloadJobs = new Map();
const decryptCache = new Map();
const JOB_TTL_MS = 1000 * 60 * 30;

function sanitizeFilename(name = "file") {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim();
}

function normalizeUrl(value = "") {
  if (typeof value !== "string") return "";

  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  return "";
}

function isDecryptStreamUrl(url = "") {
  return url.includes("/dramabox/decrypt-stream?url=");
}

function unwrapDecryptStreamUrl(url = "") {
  try {
    const parsed = new URL(url);
    const nestedUrl = parsed.searchParams.get("url");

    if (nestedUrl && parsed.pathname.includes("/dramabox/decrypt-stream")) {
      return nestedUrl;
    }
  } catch {
    return url;
  }

  return url;
}

function getExtensionFromUrl(url = "") {
  const clean = unwrapDecryptStreamUrl(url).split("?")[0].toLowerCase();

  if (clean.endsWith(".mp4")) return ".mp4";
  if (clean.endsWith(".m3u8")) return ".m3u8";
  if (clean.endsWith(".mov")) return ".mov";
  if (clean.endsWith(".webm")) return ".webm";
  if (clean.endsWith(".mkv")) return ".mkv";

  return ".mp4";
}

function buildDownloadFileName(title = "dramabox") {
  const safeTitle = sanitizeFilename(title || "dramabox");
  const asciiFallback =
    safeTitle
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .trim() || "dramabox";

  return {
    safeTitle,
    asciiFallback,
  };
}

function createJobId() {
  return crypto.randomBytes(12).toString("hex");
}

function cleanupExpiredJobs() {
  const now = Date.now();

  for (const [jobId, job] of singleDownloadJobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      singleDownloadJobs.delete(jobId);
    }
  }

  for (const [jobId, job] of zipDownloadJobs.entries()) {
    if (now - job.createdAt > JOB_TTL_MS) {
      zipDownloadJobs.delete(jobId);
    }
  }

  for (const [sourceUrl, entry] of decryptCache.entries()) {
    if (now - entry.createdAt > JOB_TTL_MS) {
      decryptCache.delete(sourceUrl);
    }
  }
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function readStreamUrl(payload) {
  return normalizeUrl(
    payload?.streamUrl ||
      payload?.data?.streamUrl ||
      payload?.result?.streamUrl ||
      payload?.data?.result?.streamUrl
  );
}

async function decryptSourceUrl(sourceUrl) {
  const normalizedUrl = normalizeUrl(sourceUrl);

  if (!normalizedUrl) {
    throw new Error("Invalid source URL.");
  }

  if (isDecryptStreamUrl(normalizedUrl)) {
    return normalizedUrl;
  }

  if (decryptCache.has(normalizedUrl)) {
    return decryptCache.get(normalizedUrl).streamUrl;
  }

  const response = await fetch(
    `${DECRYPT_API_BASE_URL}/dramabox/decrypt?url=${encodeURIComponent(
      normalizedUrl
    )}`,
    {
      headers: {
        accept: "application/json, text/plain, */*",
      },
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

  decryptCache.set(normalizedUrl, {
    createdAt: Date.now(),
    streamUrl,
  });

  return streamUrl;
}

async function resolveDownloadSourceUrl(sourceUrl, originalUrl) {
  const preferredUrl = normalizeUrl(sourceUrl);
  const fallbackUrl = normalizeUrl(originalUrl);
  const candidateUrl = preferredUrl || fallbackUrl;

  if (!candidateUrl) {
    throw new Error("No download URL found.");
  }

  if (isDecryptStreamUrl(candidateUrl)) {
    return candidateUrl;
  }

  return await decryptSourceUrl(candidateUrl);
}

setInterval(cleanupExpiredJobs, 1000 * 60 * 5);

app.get("/", (_req, res) => {
  res.send("Download server is running");
});

app.post("/api/create-download-file-job", (req, res) => {
  try {
    const { sourceUrl, originalUrl, fileName } = req.body || {};

    if (!sourceUrl && !originalUrl) {
      return res.status(400).json({ message: "sourceUrl is required" });
    }

    const cleanBaseName = sanitizeFilename(fileName || "episode") || "episode";
    const ext = getExtensionFromUrl(sourceUrl || originalUrl);
    const finalFileName = `${cleanBaseName}${ext}`;
    const jobId = createJobId();

    singleDownloadJobs.set(jobId, {
      createdAt: Date.now(),
      sourceUrl,
      originalUrl,
      fileName: finalFileName,
    });

    return res.json({
      ok: true,
      jobId,
      downloadUrl: `${DOWNLOAD_PUBLIC_BASE_URL}/api/download-file/${jobId}/${encodeURIComponent(
        finalFileName
      )}`,
    });
  } catch (err) {
    console.error("Create single job error:", err);
    return res.status(500).json({ message: "Cannot create single download job" });
  }
});

app.get("/api/download-file/:jobId/:fileName", async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = singleDownloadJobs.get(jobId);

    if (!job) {
      return res.status(404).send("Download job not found or expired.");
    }

    const sourceUrl = await resolveDownloadSourceUrl(job.sourceUrl, job.originalUrl);
    const rawFileName = decodeURIComponent(
      job.fileName || req.params.fileName || "episode.mp4"
    );
    const cleanBaseName =
      sanitizeFilename(rawFileName.replace(/\.[^/.]+$/, "")) || "episode";

    const ext = getExtensionFromUrl(job.originalUrl || sourceUrl);
    const { safeTitle, asciiFallback } = buildDownloadFileName(cleanBaseName);
    const finalFileName = `${safeTitle}${ext}`;

    singleDownloadJobs.delete(jobId);

    res.status(200);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiFallback}${ext}"; filename*=UTF-8''${encodeURIComponent(
        finalFileName
      )}`
    );
    res.setHeader("Cache-Control", "no-store");
    res.flushHeaders();

    console.log(`Downloading single file -> ${sourceUrl}`);

    const response = await fetch(sourceUrl);

    if (!response.ok || !response.body) {
      console.error("Single source failed:", response.status);
      return res.end();
    }

    const nodeStream = Readable.fromWeb(response.body);

    nodeStream.on("error", (err) => {
      console.error("Single download stream error:", err);
      res.end();
    });

    nodeStream.pipe(res);
  } catch (err) {
    console.error("Single download error:", err);
    if (!res.headersSent) {
      return res.status(500).send(err.message || "Cannot download file.");
    }
    res.end();
  }
});

app.post("/api/create-download-zip-job", (req, res) => {
  try {
    const { title, episodes } = req.body || {};

    if (!episodes || !Array.isArray(episodes) || episodes.length === 0) {
      return res.status(400).json({ message: "Episodes list is required" });
    }

    const cleanTitle = sanitizeFilename(title || "dramabox") || "dramabox";
    const finalZipName = `${cleanTitle}.zip`;
    const jobId = createJobId();

    zipDownloadJobs.set(jobId, {
      createdAt: Date.now(),
      title: cleanTitle,
      episodes,
      fileName: finalZipName,
    });

    return res.json({
      ok: true,
      jobId,
      downloadUrl: `${DOWNLOAD_PUBLIC_BASE_URL}/api/download-zip/${jobId}/${encodeURIComponent(
        finalZipName
      )}`,
    });
  } catch (err) {
    console.error("Create zip job error:", err);
    return res.status(500).json({ message: "Cannot create zip job" });
  }
});

app.get("/api/download-zip/:jobId/:fileName", async (req, res) => {
  try {
    const { jobId } = req.params;
    const job = zipDownloadJobs.get(jobId);

    if (!job) {
      return res.status(404).send("ZIP job not found or expired.");
    }

    const episodes = job.episodes || [];
    if (!episodes.length) {
      return res.status(400).send("Episodes list is empty.");
    }

    const rawFileName = decodeURIComponent(
      job.fileName || req.params.fileName || "dramabox.zip"
    );
    const cleanBaseName =
      sanitizeFilename(rawFileName.replace(/\.zip$/i, "")) || "dramabox";

    const { safeTitle, asciiFallback } = buildDownloadFileName(cleanBaseName);
    const zipName = `${safeTitle}.zip`;

    zipDownloadJobs.delete(jobId);

    res.status(200);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiFallback}.zip"; filename*=UTF-8''${encodeURIComponent(
        zipName
      )}`
    );
    res.setHeader("Cache-Control", "no-store");
    res.flushHeaders();

    const archive = archiver("zip", {
      store: true,
    });

    archive.on("error", (err) => {
      console.error("Archive error:", err);
      if (!res.headersSent) {
        res.status(500).send("ZIP archive failed.");
      } else {
        res.end();
      }
    });

    archive.pipe(res);

    for (let i = 0; i < episodes.length; i += 1) {
      const ep = episodes[i];

      try {
        const resolvedUrl = await resolveDownloadSourceUrl(
          ep.downloadUrl || ep.playUrl,
          ep.originalUrl || ep.playUrl
        );

        console.log(`Downloading ZIP item: ${ep.title} -> ${resolvedUrl}`);

        const response = await fetch(resolvedUrl);

        if (!response.ok || !response.body) {
          console.error("ZIP source failed:", ep.title, response.status);
          continue;
        }

        const ext = getExtensionFromUrl(ep.originalUrl || resolvedUrl);
        const fileName = `${String(i + 1).padStart(2, "0")} - ${sanitizeFilename(
          ep.title || `EP ${i + 1}`
        )}${ext}`;

        const nodeStream = Readable.fromWeb(response.body);
        archive.append(nodeStream, { name: fileName });
      } catch (err) {
        console.error("ZIP episode failed:", ep.title, err.message);
      }
    }

    await archive.finalize();
  } catch (err) {
    console.error("ZIP error:", err);
    if (!res.headersSent) {
      return res.status(500).send(err.message || "Cannot create zip file.");
    }
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`Download server running at ${DOWNLOAD_PUBLIC_BASE_URL}`);
});
