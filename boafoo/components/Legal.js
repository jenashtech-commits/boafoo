import Link from 'next/link';
export default function Legal({ title, children }) {
  return (
    <div className="wrap">
      <header className="top"><Link href="/" className="brand"><img src="/icons/icon-192.png" alt="" width="36" height="36" />Boafoɔ</Link></header>
      <div className="card" style={{ lineHeight: 1.55 }}>
        <h2>{title}</h2>
        <div className="mu">Last updated: [DATE]. Replace every [BRACKETED] item and have a Ghanaian lawyer review before launch.</div>
        {children}
      </div>
    </div>
  );
}
