import { motion } from "framer-motion";
import { MOVIE_FALLBACK } from "../api/dramaboxApi";

export default function MovieCard({ movie, onClick }) {
  return (
    <motion.div
      whileHover={{ y: -6 }}
      whileTap={{ scale: 0.98 }}
      className="movie-card"
      onClick={() => onClick(movie)}
    >
      <div className="movie-cover-wrap">
        <img
          src={movie.cover}
          alt={movie.title}
          className="movie-cover"
          onError={(e) => {
            e.currentTarget.src = MOVIE_FALLBACK;
          }}
        />
        <span className="movie-badge">{movie.episodes} eps</span>
      </div>

      <div className="movie-info">
        <div className="movie-title">{movie.title}</div>
        <div className="movie-views">{movie.views} views</div>
      </div>
    </motion.div>
  );
}