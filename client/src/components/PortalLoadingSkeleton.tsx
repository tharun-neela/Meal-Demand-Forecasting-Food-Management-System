export default function PortalLoadingSkeleton() {
  return (
    <div
      style={{
        padding: "1.5rem",
        display: "flex",
        flexDirection: "column",
        gap: "1.25rem",
        minHeight: "65vh",
      }}
      aria-busy="true"
      aria-label="Loading page content"
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "1rem",
        }}
      >
        {[1, 2, 3, 4].map((card) => (
          <div
            key={card}
            style={{
              height: "104px",
              borderRadius: "14px",
              border: "1px solid #e2e8f0",
              background:
                "linear-gradient(90deg, #f8fafc 25%, #f1f5f9 50%, #f8fafc 75%)",
            }}
          />
        ))}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: "340px",
          borderRadius: "16px",
          border: "1px solid #e2e8f0",
          background:
            "linear-gradient(90deg, #f8fafc 25%, #f1f5f9 50%, #f8fafc 75%)",
        }}
      />
    </div>
  );
}
