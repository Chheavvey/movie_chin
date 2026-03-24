const tabs = [
  { key: "trending", label: "Trending" },
  { key: "latest", label: "Latest" },
  { key: "vip", label: "VIP" },
  { key: "dubindo", label: "Dub Indo" },
  { key: "randomdrama", label: "Random" },
  { key: "foryou", label: "For You" },
  { key: "populersearch", label: "Popular Search" },
];

export default function Tabs({ activeTab, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          className={`tab-btn ${activeTab === tab.key ? "active" : ""}`}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}