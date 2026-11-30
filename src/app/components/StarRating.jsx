"use client";

const GOLD = "#f59e0b";
const GREY = "#cbd5e1";

// Five stars. With onChange it is a picker (click a star), without it it just shows the value.
// Inline colours and sizes on purpose: some pages style every <span> inside their lists.
export default function StarRating({ value = 0, onChange, size = 22 }) {
    const stars = [1, 2, 3, 4, 5];

    if (!onChange) {
        return (
            <span
                role="img"
                aria-label={`${value} out of 5 stars`}
                style={{ fontSize: size, lineHeight: 1, letterSpacing: 1, color: GOLD }}
            >
                {stars.map((n) => (
                    <span key={n} style={{ color: n <= value ? GOLD : GREY, fontSize: size }}>
                        ★
                    </span>
                ))}
            </span>
        );
    }

    return (
        <div role="group" aria-label="Your rating" style={{ display: "inline-flex", gap: 4 }}>
            {stars.map((n) => (
                <button
                    key={n}
                    type="button"
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                    aria-pressed={value === n}
                    onClick={() => onChange(n)}
                    style={{
                        border: 0,
                        background: "transparent",
                        padding: 2,
                        cursor: "pointer",
                        fontSize: size + 6,
                        lineHeight: 1,
                        color: n <= value ? GOLD : GREY,
                    }}
                >
                    ★
                </button>
            ))}
        </div>
    );
}

// "★ 4.5 (6 ratings)", or a quiet note when nobody has rated yet.
export function RatingSummary({ average, count }) {
    if (!count) {
        return <span style={{ color: "#71839a", fontSize: 13 }}>No ratings yet</span>;
    }
    return (
        <span style={{ color: "#172b4d", fontSize: 13, fontWeight: 700 }}>
            <span style={{ color: GOLD, fontSize: 14 }}>★</span> {average.toFixed(1)}
            <span style={{ color: "#71839a", fontWeight: 400 }}>
                {" "}
                ({count} rating{count === 1 ? "" : "s"})
            </span>
        </span>
    );
}