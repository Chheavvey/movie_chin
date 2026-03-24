import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Header from "../components/Header";
import EpisodeRow from "../components/EpisodeRow";
import {
  decryptVideoUrl,
  getAllEpisodes,
  getDownloadServerBaseUrl,
  getMovieDetail,
} from "../api/dramaboxApi";

function PlayerModal({
  open,
  detailTitle,
  currentEpisode,
  currentEpisodeIndex,
  totalEpisodes,
  playbackUrl,
  playbackLoading,
  playbackError,
  onClose,
  onPrev,
  onNext,
}) {
  if (!open || !currentEpisode) return null;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.82)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 2147483647,
        padding: "20px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(920px, 96vw)",
          maxHeight: "92vh",
          background: "#15193a",
          border: "1px solid #2b2f58",
          borderRadius: "16px",
          overflow: "hidden",
          boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
        }}
      >
        <div
          style={{
            height: "54px",
            padding: "0 16px",
            background: "#232653",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            color: "#fff",
          }}
        >
          <div
            style={{
              fontSize: "14px",
              fontWeight: 600,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {detailTitle} - {currentEpisode.title}
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              background: "transparent",
              color: "#fff",
              border: "none",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            minHeight: "320px",
            background: "#000",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {playbackLoading ? (
            <div style={{ color: "#cbd5e1", fontSize: "14px" }}>
              Preparing decrypted stream...
            </div>
          ) : playbackError ? (
            <div
              style={{
                color: "#fca5a5",
                fontSize: "14px",
                padding: "24px",
                textAlign: "center",
              }}
            >
              {playbackError}
            </div>
          ) : playbackUrl ? (
            <video
              key={playbackUrl}
              src={playbackUrl}
              controls
              autoPlay
              playsInline
              preload="auto"
              style={{
                width: "100%",
                maxHeight: "72vh",
                background: "#000",
                display: "block",
              }}
            />
          ) : (
            <div style={{ color: "#cbd5e1", fontSize: "14px" }}>
              No playable stream found.
            </div>
          )}
        </div>

        <div
          style={{
            minHeight: "54px",
            padding: "10px 16px",
            background: "#232653",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <button
            type="button"
            onClick={onPrev}
            disabled={currentEpisodeIndex === 0 || playbackLoading}
            style={{
              minWidth: "100px",
              height: "38px",
              borderRadius: "10px",
              background: "#6366f1",
              color: "#fff",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              fontWeight: 600,
              cursor:
                currentEpisodeIndex === 0 || playbackLoading
                  ? "not-allowed"
                  : "pointer",
              opacity: currentEpisodeIndex === 0 || playbackLoading ? 0.5 : 1,
            }}
          >
            <ChevronLeft size={16} />
            Prev
          </button>

          <div
            style={{
              flex: 1,
              textAlign: "center",
              color: "#fff",
              fontSize: "14px",
              fontWeight: 600,
            }}
          >
            {currentEpisode.title} ({currentEpisodeIndex + 1}/{totalEpisodes})
          </div>

          <button
            type="button"
            onClick={onNext}
            disabled={currentEpisodeIndex === totalEpisodes - 1 || playbackLoading}
            style={{
              minWidth: "100px",
              height: "38px",
              borderRadius: "10px",
              background: "#6366f1",
              color: "#fff",
              border: "none",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              fontWeight: 600,
              cursor:
                currentEpisodeIndex === totalEpisodes - 1 || playbackLoading
                  ? "not-allowed"
                  : "pointer",
              opacity:
                currentEpisodeIndex === totalEpisodes - 1 || playbackLoading
                  ? 0.5
                  : 1,
            }}
          >
            Next
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function DetailPage({ movie, onBack }) {
  const [detail, setDetail] = useState(movie);
  const [episodes, setEpisodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [playerOpen, setPlayerOpen] = useState(false);
  const [currentEpisodeIndex, setCurrentEpisodeIndex] = useState(0);
  const [playbackUrl, setPlaybackUrl] = useState("");
  const [playbackLoading, setPlaybackLoading] = useState(false);
  const [playbackError, setPlaybackError] = useState("");

  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState("");

  useEffect(() => {
    loadDetailAndEpisodes();
  }, [movie.id]);

  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === "Escape") setPlayerOpen(false);
    };

    if (playerOpen) {
      window.addEventListener("keydown", handleEsc);
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      window.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = "";
    };
  }, [playerOpen]);

  useEffect(() => {
    let cancelled = false;

    async function preparePlayback() {
      if (!playerOpen) return;

      const episode = episodes[currentEpisodeIndex];
      if (!episode) {
        setPlaybackUrl("");
        setPlaybackError("This episode is not available.");
        return;
      }

      const sourceUrl = episode.streamUrl || episode.playUrl || episode.downloadUrl;
      if (!sourceUrl) {
        setPlaybackUrl("");
        setPlaybackError("This episode does not have a playable URL.");
        return;
      }

      setPlaybackLoading(true);
      setPlaybackError("");

      try {
        const resolvedStreamUrl = episode.streamUrl || (await decryptVideoUrl(sourceUrl));

        if (cancelled) return;

        setPlaybackUrl(resolvedStreamUrl);
        setEpisodes((prev) =>
          prev.map((ep) =>
            ep.id === episode.id
              ? {
                  ...ep,
                  streamUrl: resolvedStreamUrl,
                  downloadUrl: resolvedStreamUrl,
                }
              : ep
          )
        );
      } catch (err) {
        if (cancelled) return;
        setPlaybackUrl("");
        setPlaybackError(err.message || "Cannot decrypt this video.");
      } finally {
        if (!cancelled) {
          setPlaybackLoading(false);
        }
      }
    }

    preparePlayback();

    return () => {
      cancelled = true;
    };
  }, [playerOpen, currentEpisodeIndex, episodes]);

  async function loadDetailAndEpisodes() {
    try {
      setLoading(true);
      setError("");
      setCurrentEpisodeIndex(0);
      setPlayerOpen(false);
      setPlaybackUrl("");
      setPlaybackError("");
      setDownloadProgress("");

      const [detailData, episodeData] = await Promise.all([
        getMovieDetail(movie.id),
        getAllEpisodes(movie.id),
      ]);

      setDetail(detailData);
      setEpisodes(episodeData);
    } catch {
      setError("Cannot load movie detail.");
      setEpisodes([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadAll() {
    if (!episodes.length || downloadingAll) return;

    try {
      setDownloadingAll(true);
      setDownloadProgress("Preparing ZIP download...");

      const payload = {
        title: detail.title,
        episodes: episodes.map((ep) => ({
          title: ep.title,
          playUrl: ep.playUrl,
          downloadUrl: ep.streamUrl || ep.downloadUrl || ep.playUrl,
          originalUrl: ep.playUrl,
        })),
      };

      const response = await fetch(
        `${getDownloadServerBaseUrl()}/api/create-download-zip-job`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!data.downloadUrl) {
        throw new Error("No ZIP download URL returned");
      }

      setDownloadProgress("Download started.");
      window.location.href = data.downloadUrl;
    } catch (err) {
      console.error(err);
      alert(err.message || "Cannot start ZIP download.");
      setDownloadProgress("");
    } finally {
      setDownloadingAll(false);
    }
  }

  function handleOpenPlayer(episode) {
    const index = episodes.findIndex((ep) => ep.id === episode.id);

    if (!episode.playUrl && !episode.downloadUrl && !episode.streamUrl) {
      alert("This episode does not have a playable URL.");
      return;
    }

    setCurrentEpisodeIndex(index >= 0 ? index : 0);
    setPlaybackUrl(episode.streamUrl || "");
    setPlaybackError("");
    setPlayerOpen(true);
  }

  function handleClosePlayer() {
    setPlayerOpen(false);
    setPlaybackLoading(false);
    setPlaybackError("");
    setPlaybackUrl("");
  }

  function handlePrevEpisode() {
    setCurrentEpisodeIndex((prev) => (prev > 0 ? prev - 1 : prev));
  }

  function handleNextEpisode() {
    setCurrentEpisodeIndex((prev) =>
      prev < episodes.length - 1 ? prev + 1 : prev
    );
  }

  const currentEpisode = useMemo(
    () => episodes[currentEpisodeIndex] || null,
    [episodes, currentEpisodeIndex]
  );

  return (
    <div className="container">
      <Header />

      <button className="back-btn" onClick={onBack} type="button">
        <ArrowLeft size={16} />
        Back to Movies
      </button>

      <div className="detail-card">
        <img src={detail.cover} alt={detail.title} className="detail-cover" />

        <div className="detail-info">
          <h2>{detail.title}</h2>
          <p>{detail.description || "No description."}</p>

          <div className="detail-meta">
            <span>{detail.episodes} eps</span>
            <span>{detail.views} views</span>
          </div>

          <div
            className="detail-actions"
            style={{ gap: "12px", flexWrap: "wrap" }}
          >
            <button
              className="primary-btn"
              onClick={handleDownloadAll}
              type="button"
              disabled={downloadingAll}
              style={{
                opacity: downloadingAll ? 0.7 : 1,
                cursor: downloadingAll ? "not-allowed" : "pointer",
              }}
            >
              <Download size={16} />
              Download All Episodes
            </button>

            {downloadProgress ? (
              <div style={{ color: "#cbd5e1", fontSize: "14px" }}>
                {downloadProgress}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="status-box">Loading episodes...</div>
      ) : error ? (
        <div className="status-box error">{error}</div>
      ) : episodes.length === 0 ? (
        <div className="status-box">No episodes found.</div>
      ) : (
        <div className="episodes-list">
          {episodes.map((episode) => (
            <EpisodeRow
              key={episode.id}
              episode={episode}
              onPlay={handleOpenPlayer}
              dramaTitle={detail.title}
            />
          ))}
        </div>
      )}

      <PlayerModal
        open={playerOpen}
        detailTitle={detail.title}
        currentEpisode={currentEpisode}
        currentEpisodeIndex={currentEpisodeIndex}
        totalEpisodes={episodes.length}
        playbackUrl={playbackUrl}
        playbackLoading={playbackLoading}
        playbackError={playbackError}
        onClose={handleClosePlayer}
        onPrev={handlePrevEpisode}
        onNext={handleNextEpisode}
      />
    </div>
  );
}
