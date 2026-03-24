import { useState } from "react";
import { Download, Play } from "lucide-react";
import {
  decryptVideoUrl,
  EPISODE_FALLBACK,
  getDownloadServerBaseUrl,
} from "../api/dramaboxApi";

function sanitizeFilename(name = "download") {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim();
}

export default function EpisodeRow({
  episode,
  onPlay,
  dramaTitle = "DramaBox",
}) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    const sourceUrl = episode.playUrl || episode.downloadUrl || episode.streamUrl;

    if (!sourceUrl || downloading) {
      if (!sourceUrl) {
        alert("No download URL found.");
      }
      return;
    }

    try {
      setDownloading(true);

      const fileName = `${sanitizeFilename(dramaTitle)} - ${sanitizeFilename(
        episode.title || "Episode"
      )}`;

      const resolvedDownloadUrl =
        episode.streamUrl || (await decryptVideoUrl(sourceUrl));

      const response = await fetch(
        `${getDownloadServerBaseUrl()}/api/create-download-file-job`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sourceUrl: resolvedDownloadUrl,
            originalUrl: sourceUrl,
            fileName,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!data.downloadUrl) {
        throw new Error("No download URL returned");
      }

      window.location.href = data.downloadUrl;
    } catch (err) {
      console.error(err);
      alert(err.message || "Cannot start episode download.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="episode-row">
      <img
        src={episode.thumbnail}
        alt={episode.title}
        className="episode-thumb"
        onError={(e) => {
          e.currentTarget.src = EPISODE_FALLBACK;
        }}
      />

      <div className="episode-content">
        <div className="episode-title">{episode.title}</div>
      </div>

      <div className="episode-actions">
        <button
          className="icon-btn play-btn"
          type="button"
          onClick={() => onPlay(episode)}
        >
          <Play size={16} />
        </button>

        <button
          className="icon-btn download-btn"
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          style={{
            opacity: downloading ? 0.6 : 1,
            cursor: downloading ? "not-allowed" : "pointer",
          }}
        >
          <Download size={16} />
        </button>
      </div>
    </div>
  );
}
