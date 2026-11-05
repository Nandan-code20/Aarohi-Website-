// Grey loading shapes in the size of the real cards, so the page does not jump when data arrives.
//   <SkeletonCards n={8} />          inside a grid, while products load
//   <SkeletonLines n={3} />          for a block of text
// They are hidden from screen readers; put a visually-hidden "Loading…" message next to them.

export function SkeletonCard() {
  return (
    <div className="skel" aria-hidden="true">
      <div className="skel-media" />
      <i className="skel-line" />
      <i className="skel-line short" />
      <i className="skel-line btnlike" />
    </div>
  );
}

export function SkeletonCards({ n = 4, as: Tag = 'li' }) {
  return Array.from({ length: n }, (_, k) => <Tag key={k} className="skel-item"><SkeletonCard /></Tag>);
}

export function SkeletonLines({ n = 3 }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: n }, (_, k) => <i key={k} className={`skel-line ${k === n - 1 ? 'short' : ''}`} style={{ marginInline: 0 }} />)}
    </div>
  );
}
