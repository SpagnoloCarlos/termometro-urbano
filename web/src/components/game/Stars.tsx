/** Estrellas ganadas, de tres. */
export default function Stars({ count, large = false }: { count: number; large?: boolean }) {
  return (
    <span role="img" aria-label={`${count} de 3 estrellas`} className="inline-flex gap-1">
      {[1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 24 24" className={`${large ? "size-10" : "size-5"} ${i <= count ? "fill-heat" : "fill-line"}`} aria-hidden>
          <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8z" />
        </svg>
      ))}
    </span>
  );
}
