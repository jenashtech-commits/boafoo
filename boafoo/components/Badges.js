export function Rating({ avg, count }) {
  return count > 0
    ? <span className="rate">★ {Number(avg).toFixed(1)} <span className="mu">({count})</span></span>
    : <span className="rate new">New</span>;
}
export function VerifiedBadge() {
  return <span className="vbadge" title="Identity checked with a Ghana Card and live selfie">✔ ID verified</span>;
}
