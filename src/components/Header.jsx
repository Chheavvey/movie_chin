import { Film } from "lucide-react";

export default function Header() {
  return (
    <div className="header">
      <div className="brand-row">
        <div className="brand-icon">
          <Film size={22} />
        </div>
        <h1>VdoComB - DramaBox Downloader</h1>
      </div>
      <p>Browse & download drama episodes</p>
    </div>
  );
}