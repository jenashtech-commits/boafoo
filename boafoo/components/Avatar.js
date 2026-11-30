export default function Avatar({ url, name, size = 44 }) {
  const s = { width: size, height: size, borderRadius: '50%', flexShrink: 0 };
  return url
    ? <img src={url} alt="" style={{ ...s, objectFit: 'cover' }} />
    : <div className="av0" style={{ ...s, fontSize: size * 0.42 }}>{(name || '?')[0].toUpperCase()}</div>;
}
