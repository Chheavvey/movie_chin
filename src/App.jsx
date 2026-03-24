import { useState } from "react";
import HomePage from "./pages/HomePage";
import DetailPage from "./pages/DetailPage";

export default function App() {
  const [selectedMovie, setSelectedMovie] = useState(null);

  return (
    <div className="app-shell">
      {!selectedMovie ? (
        <HomePage onSelectMovie={setSelectedMovie} />
      ) : (
        <DetailPage
          movie={selectedMovie}
          onBack={() => setSelectedMovie(null)}
        />
      )}
    </div>
  );
}