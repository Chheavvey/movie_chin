import { useEffect, useMemo, useState } from "react";
import Header from "../components/Header";
import Tabs from "../components/Tabs";
import MovieCard from "../components/MovieCard";
import { getCollection, searchMovies } from "../api/dramaboxApi";

export default function HomePage({ onSelectMovie }) {
  const [activeTab, setActiveTab] = useState("trending");
  const [movies, setMovies] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadCollection(activeTab);
  }, [activeTab]);

  async function loadCollection(type) {
    try {
      setLoading(true);
      setError("");
      const data = await getCollection(type);
      setMovies(data);
    } catch (err) {
      setError("Cannot load movie list.");
      setMovies([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleSearch(e) {
    e.preventDefault();

    if (!keyword.trim()) {
      loadCollection(activeTab);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const data = await searchMovies(keyword.trim());
      setMovies(data);
    } catch (err) {
      setError("Search failed.");
      setMovies([]);
    } finally {
      setLoading(false);
    }
  }

  const renderMovies = useMemo(() => movies || [], [movies]);

  return (
    <div className="container">
      <Header />

      <form className="search-form" onSubmit={handleSearch}>
        <input
          className="search-input"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Search drama title..."
        />
        <button className="primary-btn" type="submit">
          Search
        </button>
      </form>

      <div className="section-title">Drama Collection</div>

      <Tabs activeTab={activeTab} onChange={setActiveTab} />

      {loading ? (
        <div className="status-box">Loading movies...</div>
      ) : error ? (
        <div className="status-box error">{error}</div>
      ) : renderMovies.length === 0 ? (
        <div className="status-box">No data found.</div>
      ) : (
        <div className="movie-grid">
          {renderMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              onClick={onSelectMovie}
            />
          ))}
        </div>
      )}
    </div>
  );
}