export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-stone-50">
      <div className="text-center px-6">
        <h1 className="text-5xl font-semibold tracking-tight text-stone-300" style={{ fontFamily: 'var(--font-serif)' }}>
          404
        </h1>
        <p className="mt-4 text-lg text-stone-400">
          The page you're looking for doesn't exist.
        </p>
      </div>
    </div>
  );
}
